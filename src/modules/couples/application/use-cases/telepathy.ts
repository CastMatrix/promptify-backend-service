import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TelepathyPromptRepository,
  TelepathySessionRepository,
} from '@/modules/couples/domain/repositories/telepathy-repository';
import {
  emptyTelepathySession,
  entriesMatch,
  normalizeTelepathyEntry,
  pickNextPrompt,
  type TelepathyPhase,
  type TelepathyPromptRecord,
  type TelepathySessionRecord,
} from '@/modules/couples/domain/telepathy';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const TELEPATHY_UPDATE_EVENT = 'partner:telepathy:update';

/**
 * Viewer-relative telepathy session. The partner's entry and the match
 * verdict only appear once both partners answered, so neither phone can
 * peek early; streaks flip depending on which member asks.
 */
export interface TelepathyView {
  phase: TelepathyPhase;
  hasPartner: boolean;
  prompt: { text: string; category: string } | null;
  yourEntry: string | null;
  partnerEntry: string | null;
  partnerAnswered: boolean;
  youAnswered: boolean;
  youNext: boolean;
  partnerNext: boolean;
  matched: boolean | null;
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
}

function idleView(hasPartner: boolean): TelepathyView {
  return {
    phase: 'idle',
    hasPartner,
    prompt: null,
    yourEntry: null,
    partnerEntry: null,
    partnerAnswered: false,
    youAnswered: false,
    youNext: false,
    partnerNext: false,
    matched: null,
    roundsPlayed: 0,
    matches: 0,
    currentStreak: 0,
    bestStreak: 0,
  };
}

/** Builds the viewer-relative telepathy views for a home. */
export class TelepathyViews {
  constructor(
    private readonly dependencies: {
      sessions: TelepathySessionRepository;
      couples: CoupleRepository;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<TelepathyView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? idleView(Boolean(home.invitedId));
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, TelepathyView>> {
    const { sessions } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptyTelepathySession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const revealed = stored.phase === 'revealed';
    const entries = members.map((memberId): readonly [string, TelepathyView] => {
      const isCreator = memberId === home.creatorId;
      const mine = isCreator ? stored.entryA : stored.entryB;
      const theirs = isCreator ? stored.entryB : stored.entryA;
      const view: TelepathyView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        prompt:
          stored.phase !== 'idle' && stored.promptText
            ? { text: stored.promptText, category: stored.promptCategory }
            : null,
        yourEntry: mine,
        partnerEntry: revealed ? theirs : null,
        partnerAnswered: theirs !== null,
        youAnswered: mine !== null,
        youNext: revealed && (isCreator ? stored.aNext : stored.bNext),
        partnerNext: revealed && (isCreator ? stored.bNext : stored.aNext),
        matched: revealed ? entriesMatch(stored.entryA, stored.entryB) : null,
        roundsPlayed: stored.roundsPlayed,
        matches: stored.matches,
        currentStreak: stored.currentStreak,
        bestStreak: stored.bestStreak,
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: TelepathyViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, TELEPATHY_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: TelepathySessionRepository,
  homeId: string,
  now: Date,
): Promise<TelepathySessionRecord> {
  return (
    (await sessions.findSessionByHomeId(homeId)) ?? emptyTelepathySession(homeId, now)
  );
}

function dealPrompt(
  session: TelepathySessionRecord,
  prompt: TelepathyPromptRecord,
  now: Date,
): TelepathySessionRecord {
  return {
    ...session,
    phase: 'answering',
    promptId: prompt.id,
    promptText: prompt.text,
    promptCategory: prompt.category,
    entryA: null,
    entryB: null,
    aNext: false,
    bNext: false,
    updatedAt: now,
  };
}

interface MutationDeps {
  sessions: TelepathySessionRepository;
  prompts: TelepathyPromptRepository;
  views: TelepathyViews;
  publisher: RealtimePublisher;
  random?: () => number;
}

/** Deals the first prompt of a fresh telepathy run. */
export class StartTelepathy {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TelepathyView> {
    const { sessions, prompts, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing telepathy');
    }
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'idle') {
      throw new ConflictError('A telepathy prompt is already in progress');
    }
    const bank = await prompts.listPrompts();
    const prompt = pickNextPrompt(
      bank,
      session.promptId,
      this.dependencies.random ?? Math.random,
    );
    if (!prompt) {
      throw new ConflictError('Telepathy prompts are not available yet');
    }
    await sessions.upsertSession(dealPrompt(session, prompt, now));
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Locks in the caller's secret entry for the current prompt. When both
 * partners are in, the answers reveal: a match grows the streak and the
 * all-time match count exactly once, at that reveal moment.
 */
export class SubmitTelepathyEntry {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    entry: unknown;
    now?: Date;
  }): Promise<TelepathyView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'answering' || !session.promptText) {
      throw new ConflictError('No telepathy prompt is waiting for an answer');
    }
    const isCreator = input.userId === home.creatorId;
    if ((isCreator ? session.entryA : session.entryB) !== null) {
      throw new ConflictError('You already answered this prompt');
    }
    const entry = normalizeTelepathyEntry(input.entry);
    const updated: TelepathySessionRecord = {
      ...session,
      entryA: isCreator ? entry : session.entryA,
      entryB: isCreator ? session.entryB : entry,
      updatedAt: now,
    };
    if (updated.entryA !== null && updated.entryB !== null) {
      const matched = entriesMatch(updated.entryA, updated.entryB);
      const streak = matched ? session.currentStreak + 1 : 0;
      updated.phase = 'revealed';
      updated.roundsPlayed = session.roundsPlayed + 1;
      updated.matches = session.matches + (matched ? 1 : 0);
      updated.currentStreak = streak;
      updated.bestStreak = Math.max(session.bestStreak, streak);
    }
    await sessions.upsertSession(updated);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Marks the caller ready to move on; both ready deals the next prompt. */
export class NextTelepathy {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TelepathyView> {
    const { sessions, prompts, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'revealed') {
      throw new ConflictError('Answers reveal before moving on');
    }
    const isCreator = input.userId === home.creatorId;
    const marked: TelepathySessionRecord = {
      ...session,
      aNext: isCreator ? true : session.aNext,
      bNext: isCreator ? session.bNext : true,
      updatedAt: now,
    };
    if (marked.aNext && marked.bNext) {
      const bank = await prompts.listPrompts();
      const prompt = pickNextPrompt(
        bank,
        session.promptId,
        this.dependencies.random ?? Math.random,
      );
      if (!prompt) {
        throw new ConflictError('Telepathy prompts are not available yet');
      }
      await sessions.upsertSession(dealPrompt(marked, prompt, now));
    } else {
      await sessions.upsertSession(marked);
    }
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live prompt back to the lobby; stats stay. */
export class ResetTelepathy {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TelepathyView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    await sessions.upsertSession({
      ...session,
      phase: 'idle',
      promptId: null,
      promptText: null,
      promptCategory: '',
      entryA: null,
      entryB: null,
      aNext: false,
      bNext: false,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetTelepathy {
  constructor(private readonly dependencies: { views: TelepathyViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<TelepathyView> {
    return this.dependencies.views.viewFor(input.userId, input.now);
  }
}
