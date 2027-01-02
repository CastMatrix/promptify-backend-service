import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TelepathyPromptRepository,
  TelepathySessionRepository,
} from '@/modules/couples/domain/repositories/telepathy-repository';
import {
  bestTelepathyCategory,
  choicesMatch,
  dailyTelepathyPrompt,
  emptyTelepathyAnswer,
  emptyTelepathySession,
  pickTelepathyRound,
  previousUtcDay,
  readTelepathyCategory,
  readTelepathyChoice,
  readTelepathyMode,
  telepathyQuoteKey,
  utcDay,
  type TelepathyAnswerSlot,
  type TelepathyCategory,
  type TelepathyHistoryEntry,
  type TelepathyMode,
  type TelepathyPhase,
  type TelepathySessionRecord,
} from '@/modules/couples/domain/telepathy';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import { DomainException } from '@/shared/domain/domain-exception';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const TELEPATHY_UPDATE_EVENT = 'partner:telepathy:update';

export interface TelepathyPromptView {
  text: string;
  category: string;
  options: string[];
  surprise: boolean;
}

export interface TelepathyDifferedView {
  text: string;
  category: string;
  yourChoice: string;
  partnerChoice: string;
}

export interface TelepathyResultsView {
  matched: number;
  total: number;
  percent: number;
  bestCategory: string;
  quoteKey: string;
  differed: TelepathyDifferedView[];
}

export interface TelepathyView {
  phase: TelepathyPhase;
  hasPartner: boolean;
  mode: TelepathyMode;
  currentIndex: number;
  totalQuestions: number;
  prompt: TelepathyPromptView | null;
  yourChoice: number | null;
  partnerChoice: number | null;
  partnerAnswered: boolean;
  youAnswered: boolean;
  youNext: boolean;
  partnerNext: boolean;
  matched: boolean | null;
  sessionMatches: number;
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
  dayStreak: number;
  dailyPrompt: { text: string; category: string } | null;
  lastSession: TelepathyHistoryEntry | null;
  history: TelepathyHistoryEntry[];
  results: TelepathyResultsView | null;
}

function idleView(hasPartner: boolean): TelepathyView {
  return {
    phase: 'idle',
    hasPartner,
    mode: 'daily',
    currentIndex: 0,
    totalQuestions: 0,
    prompt: null,
    yourChoice: null,
    partnerChoice: null,
    partnerAnswered: false,
    youAnswered: false,
    youNext: false,
    partnerNext: false,
    matched: null,
    sessionMatches: 0,
    roundsPlayed: 0,
    matches: 0,
    currentStreak: 0,
    bestStreak: 0,
    dayStreak: 0,
    dailyPrompt: null,
    lastSession: null,
    history: [],
    results: null,
  };
}

function sessionMatches(
  answers: readonly TelepathyAnswerSlot[],
): number {
  return answers.filter(slot => choicesMatch(slot.a, slot.b)).length;
}

function resultsFor(
  session: TelepathySessionRecord,
  isCreator: boolean,
): TelepathyResultsView | null {
  if (session.phase !== 'finished') {
    return null;
  }
  const matched = sessionMatches(session.answers);
  const total = session.questions.length;
  const differed = session.questions.flatMap((question, index) => {
    const slot = session.answers[index];
    if (!slot || choicesMatch(slot.a, slot.b) || slot.a === null || slot.b === null) {
      return [];
    }
    const yours = isCreator ? slot.a : slot.b;
    const theirs = isCreator ? slot.b : slot.a;
    return [
      {
        text: question.text,
        category: question.category,
        yourChoice: question.options[yours] ?? '',
        partnerChoice: question.options[theirs] ?? '',
      },
    ];
  });
  return {
    matched,
    total,
    percent: total > 0 ? Math.round((matched / total) * 100) : 0,
    bestCategory: bestTelepathyCategory(session.questions, session.answers),
    quoteKey: telepathyQuoteKey(matched, total),
    differed,
  };
}

export class TelepathyViews {
  constructor(
    private readonly dependencies: {
      sessions: TelepathySessionRepository;
      couples: CoupleRepository;
      prompts: TelepathyPromptRepository;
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
    const { sessions, prompts } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ??
      emptyTelepathySession(home.id, now);
    const bank = await prompts.listPrompts();
    const daily = dailyTelepathyPrompt(bank, utcDay(now));
    const members = home.invitedId
      ? [home.creatorId, home.invitedId]
      : [home.creatorId];
    const question = stored.questions[stored.currentIndex] ?? null;
    const slot = stored.answers[stored.currentIndex] ?? emptyTelepathyAnswer();
    const revealed = stored.phase === 'revealed' || stored.phase === 'finished';
    const entries = members.map((memberId): readonly [string, TelepathyView] => {
      const isCreator = memberId === home.creatorId;
      const mine = isCreator ? slot.a : slot.b;
      const theirs = isCreator ? slot.b : slot.a;
      const view: TelepathyView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        mode: stored.mode,
        currentIndex: stored.currentIndex,
        totalQuestions: stored.questions.length,
        prompt:
          (stored.phase === 'answering' || stored.phase === 'revealed') && question
            ? {
                text: question.text,
                category: question.category,
                options: question.options,
                surprise: question.surprise,
              }
            : null,
        yourChoice: mine,
        partnerChoice: revealed ? theirs : null,
        partnerAnswered: theirs !== null,
        youAnswered: mine !== null,
        youNext: stored.phase === 'revealed' && (isCreator ? slot.aNext : slot.bNext),
        partnerNext: stored.phase === 'revealed' && (isCreator ? slot.bNext : slot.aNext),
        matched:
          stored.phase === 'revealed' ? choicesMatch(slot.a, slot.b) : null,
        sessionMatches: sessionMatches(stored.answers),
        roundsPlayed: stored.roundsPlayed,
        matches: stored.matches,
        currentStreak: stored.currentStreak,
        bestStreak: stored.bestStreak,
        dayStreak: stored.dayStreak,
        dailyPrompt: daily
          ? { text: daily.text, category: daily.category }
          : null,
        lastSession: stored.history[0] ?? null,
        history: stored.history,
        results: resultsFor(stored, isCreator),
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
    (await sessions.findSessionByHomeId(homeId)) ??
    emptyTelepathySession(homeId, now)
  );
}

function asValidation(error: unknown): never {
  if (error instanceof DomainException) {
    throw new ValidationError(error.message);
  }
  throw error;
}

interface MutationDeps {
  sessions: TelepathySessionRepository;
  prompts: TelepathyPromptRepository;
  views: TelepathyViews;
  publisher: RealtimePublisher;
  random?: () => number;
}

export class StartTelepathy {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    mode?: unknown;
    category?: unknown;
    now?: Date;
  }): Promise<TelepathyView> {
    const { sessions, prompts, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing telepathy');
    }
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'answering' || session.phase === 'revealed') {
      throw new ConflictError('A telepathy round is already in progress');
    }
    let mode: TelepathyMode;
    let category: TelepathyCategory | null;
    try {
      mode = readTelepathyMode(input.mode);
      category = readTelepathyCategory(input.category);
    } catch (error) {
      asValidation(error);
    }
    const bank = await prompts.listPrompts();
    const questions = pickTelepathyRound(
      bank,
      mode,
      this.dependencies.random ?? Math.random,
      category,
    );
    if (questions.length === 0) {
      throw new ConflictError('Telepathy questions are not available yet');
    }
    await sessions.upsertSession({
      ...session,
      phase: 'answering',
      mode,
      currentIndex: 0,
      questions,
      answers: questions.map(() => emptyTelepathyAnswer()),
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class SubmitTelepathyEntry {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    choice: unknown;
    now?: Date;
  }): Promise<TelepathyView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    const question = session.questions[session.currentIndex];
    if (session.phase !== 'answering' || !question) {
      throw new ConflictError('No telepathy question is waiting for an answer');
    }
    let choice: number;
    try {
      choice = readTelepathyChoice(input.choice);
    } catch (error) {
      asValidation(error);
    }
    const isCreator = input.userId === home.creatorId;
    const current = session.answers[session.currentIndex] ?? emptyTelepathyAnswer();
    if ((isCreator ? current.a : current.b) !== null) {
      throw new ConflictError('You already answered this question');
    }
    const updatedSlot: TelepathyAnswerSlot = {
      ...current,
      a: isCreator ? choice : current.a,
      b: isCreator ? current.b : choice,
    };
    const answers = session.answers.map((entry, index) =>
      index === session.currentIndex ? updatedSlot : entry,
    );
    const bothIn = updatedSlot.a !== null && updatedSlot.b !== null;
    let nextSession: TelepathySessionRecord = {
      ...session,
      answers,
      updatedAt: now,
    };
    if (bothIn) {
      const matched = choicesMatch(updatedSlot.a, updatedSlot.b);
      const streak = matched ? session.currentStreak + 1 : 0;
      nextSession = {
        ...nextSession,
        phase: 'revealed',
        matches: session.matches + (matched ? 1 : 0),
        currentStreak: streak,
        bestStreak: Math.max(session.bestStreak, streak),
      };
    }
    await sessions.upsertSession(nextSession);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class NextTelepathy {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TelepathyView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'revealed') {
      throw new ConflictError('Answers reveal before moving on');
    }
    const isCreator = input.userId === home.creatorId;
    const current = session.answers[session.currentIndex] ?? emptyTelepathyAnswer();
    const markedSlot: TelepathyAnswerSlot = {
      ...current,
      aNext: isCreator ? true : current.aNext,
      bNext: isCreator ? current.bNext : true,
    };
    const answers = session.answers.map((entry, index) =>
      index === session.currentIndex ? markedSlot : entry,
    );
    if (!(markedSlot.aNext && markedSlot.bNext)) {
      await sessions.upsertSession({ ...session, answers, updatedAt: now });
      await broadcastViews(views, home, publisher, now);
      return views.viewFor(input.userId, now);
    }

    const isLast = session.currentIndex >= session.questions.length - 1;
    if (!isLast) {
      await sessions.upsertSession({
        ...session,
        phase: 'answering',
        currentIndex: session.currentIndex + 1,
        answers,
        updatedAt: now,
      });
    } else {
      const today = utcDay(now);
      const matched = sessionMatches(answers);
      const total = session.questions.length;
      const dayStreak =
        session.lastPlayedOn === today
          ? session.dayStreak
          : session.lastPlayedOn === previousUtcDay(today)
            ? session.dayStreak + 1
            : 1;
      const history: TelepathyHistoryEntry[] = [
        {
          playedOn: today,
          mode: session.mode,
          matched,
          total,
          bestCategory: bestTelepathyCategory(session.questions, answers),
        },
        ...session.history,
      ].slice(0, 12);
      await sessions.upsertSession({
        ...session,
        phase: 'finished',
        answers,
        roundsPlayed: session.roundsPlayed + 1,
        dayStreak,
        lastPlayedOn: today,
        history,
        updatedAt: now,
      });
    }
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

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
      currentIndex: 0,
      questions: [],
      answers: [],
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
