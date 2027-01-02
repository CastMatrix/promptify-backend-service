import { randomUUID } from 'node:crypto';

import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  ScratchSessionRepository,
  ScratchSurpriseRepository,
} from '@/modules/couples/domain/repositories/scratch-repository';
import {
  SCRATCH_RULES,
  canScratchCard,
  emptyScratchSession,
  normalizeFoilTheme,
  normalizeScratchCategory,
  normalizeScratchMask,
  normalizeScratchMessage,
  normalizeMonthDay,
  normalizeScratchOccasion,
  normalizeScratchPercent,
  normalizeTimeZone,
  occasionForDay,
  dayKeyInZone,
  pickDeterministicSurprise,
  pickNextSurprise,
  unionScratchMask,
  type FoilTheme,
  type ScratchCardType,
  type ScratchOccasion,
  type ScratchPhase,
  type ScratchRevealRecord,
  type ScratchSessionRecord,
  type ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const SCRATCH_UPDATE_EVENT = 'partner:scratch:update';

/**
 * Viewer-relative scratch card. The surprise text is withheld until the
 * card is revealed, so neither phone can peek; the category stays visible
 * as a teaser while the foil is still on.
 */
export interface ScratchView {
  phase: ScratchPhase;
  hasPartner: boolean;
  foilTheme: FoilTheme;
  scratchPercent: number;
  yourScratchPercent: number;
  partnerScratchPercent: number;
  scratchMask: number[];
  surpriseCategory: string;
  surpriseText: string | null;
  dealtByMe: boolean;
  revealedByMe: boolean;
  roundsPlayed: number;
  cardType: ScratchCardType;
  occasion: ScratchOccasion | null;
  recipientMe: boolean;
  canScratch: boolean;
  canReset: boolean;
  dailyAvailable: boolean;
  occasionAvailable: ScratchOccasion | null;
  resetRequestedByMe: boolean;
  resetRequestedByPartner: boolean;
  myBirthday: string | null;
}

function idleView(hasPartner: boolean): ScratchView {
  return {
    phase: 'idle',
    hasPartner,
    foilTheme: 'gold',
    scratchPercent: 0,
    yourScratchPercent: 0,
    partnerScratchPercent: 0,
    scratchMask: [],
    surpriseCategory: '',
    surpriseText: null,
    dealtByMe: false,
    revealedByMe: false,
    roundsPlayed: 0,
    cardType: 'shared_random',
    occasion: null,
    recipientMe: false,
    canScratch: false,
    canReset: false,
    dailyAvailable: hasPartner,
    occasionAvailable: null,
    resetRequestedByMe: false,
    resetRequestedByPartner: false,
    myBirthday: null,
  };
}

export interface ScratchHistoryItem {
  id: string;
  surpriseText: string;
  surpriseCategory: string;
  cardType: ScratchCardType;
  occasion: ScratchOccasion | null;
  foilTheme: FoilTheme;
  dealtByMe: boolean;
  revealedByMe: boolean;
  youParticipated: boolean;
  partnerParticipated: boolean;
  revealedAt: string;
}

/** Builds the viewer-relative scratch views for a home. */
export class ScratchViews {
  constructor(
    private readonly dependencies: {
      sessions: ScratchSessionRepository;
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

  async viewFor(userId: string, now: Date = new Date()): Promise<ScratchView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? idleView(Boolean(home.invitedId));
  }

  async viewsForHome(home: HomeRecord, now: Date = new Date()): Promise<Map<string, ScratchView>> {
    const { sessions } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptyScratchSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const revealed = stored.phase === 'revealed';
    const live = stored.phase !== 'idle';
    const entries = members.map((memberId): readonly [string, ScratchView] => {
      const yours =
        memberId === home.creatorId ? stored.creatorScratchPercent : stored.invitedScratchPercent;
      const theirs =
        memberId === home.creatorId ? stored.invitedScratchPercent : stored.creatorScratchPercent;
      const view: ScratchView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        foilTheme: stored.foilTheme,
        scratchPercent: stored.scratchPercent,
        yourScratchPercent: live ? yours : 0,
        partnerScratchPercent: live ? theirs : 0,
        scratchMask: live ? stored.scratchMask : [],
        surpriseCategory: live ? stored.surpriseCategory : '',
        surpriseText: revealed ? stored.surpriseText : null,
        dealtByMe: stored.dealtByUserId === memberId,
        revealedByMe: revealed && stored.revealedByUserId === memberId,
        roundsPlayed: stored.roundsPlayed,
        cardType: live ? stored.cardType : 'shared_random',
        occasion: live ? stored.occasion : null,
        recipientMe: stored.recipientUserId === memberId,
        canScratch: canScratchCard(stored, memberId),
        canReset: canResetCard(stored, memberId),
        dailyAvailable:
          Boolean(home.invitedId) && stored.lastDailyKey !== dayKeyInZone(now, stored.timezone),
        occasionAvailable: occasionForDay(now, home.linkedAt, stored.timezone, [
          stored.creatorBirthday,
          stored.invitedBirthday,
        ]),
        resetRequestedByMe: stored.resetRequestedByUserId === memberId,
        resetRequestedByPartner:
          Boolean(stored.resetRequestedByUserId) && stored.resetRequestedByUserId !== memberId,
        myBirthday: memberId === home.creatorId ? stored.creatorBirthday : stored.invitedBirthday,
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: ScratchViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, SCRATCH_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: ScratchSessionRepository,
  homeId: string,
  now: Date,
): Promise<ScratchSessionRecord> {
  return (await sessions.findSessionByHomeId(homeId)) ?? emptyScratchSession(homeId, now);
}

function otherMemberId(home: HomeRecord, userId: string): string {
  if (home.creatorId === userId) {
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing scratch-off');
    }
    return home.invitedId;
  }
  return home.creatorId;
}

function canResetCard(session: ScratchSessionRecord, userId: string): boolean {
  if (session.phase === 'idle') {
    return false;
  }
  if (session.cardType === 'partner_created' && session.phase === 'active') {
    if (session.scratchPercent > 0) {
      return session.recipientUserId === userId;
    }
    return session.dealtByUserId === userId || session.recipientUserId === userId;
  }
  return true;
}

function idleLiveCard(session: ScratchSessionRecord, now: Date): ScratchSessionRecord {
  return {
    ...session,
    phase: 'idle',
    surpriseId: null,
    surpriseText: null,
    surpriseCategory: '',
    scratchPercent: 0,
    creatorScratchPercent: 0,
    invitedScratchPercent: 0,
    scratchMask: [],
    dealtByUserId: null,
    revealedByUserId: null,
    cardType: 'shared_random',
    recipientUserId: null,
    occasion: null,
    dailyKey: null,
    resetRequestedByUserId: null,
    updatedAt: now,
  };
}

function dealSurprise(
  session: ScratchSessionRecord,
  surprise: ScratchSurpriseRecord,
  userId: string,
  now: Date,
  extras: {
    cardType: ScratchCardType;
    recipientUserId?: string | null;
    occasion?: ScratchOccasion | null;
    dailyKey?: string | null;
    foilTheme?: FoilTheme;
    surpriseText?: string;
    surpriseCategory?: string;
  },
): ScratchSessionRecord {
  return {
    ...session,
    phase: 'active',
    surpriseId: surprise.id,
    surpriseText: extras.surpriseText ?? surprise.text,
    surpriseCategory: extras.surpriseCategory ?? surprise.category,
    foilTheme: extras.foilTheme ?? session.foilTheme,
    scratchPercent: 0,
    creatorScratchPercent: 0,
    invitedScratchPercent: 0,
    scratchMask: [],
    dealtByUserId: userId,
    revealedByUserId: null,
    cardType: extras.cardType,
    recipientUserId: extras.recipientUserId ?? null,
    occasion: extras.occasion ?? null,
    dailyKey: extras.dailyKey ?? null,
    lastDailyKey: extras.dailyKey ?? session.lastDailyKey,
    resetRequestedByUserId: null,
    updatedAt: now,
  };
}

function requireLinked(home: HomeRecord): void {
  if (!home.invitedId) {
    throw new ConflictError('Link with your partner before playing scratch-off');
  }
}

function requireScratchTurn(session: ScratchSessionRecord, userId: string): void {
  if (!canScratchCard(session, userId)) {
    throw new AuthorizationError('Only the intended partner can scratch this card');
  }
}

interface MutationDeps {
  sessions: ScratchSessionRepository;
  surprises: ScratchSurpriseRepository;
  views: ScratchViews;
  publisher: RealtimePublisher;
  random?: () => number;
}

/** Deals a fresh hidden surprise under the foil. */
export class DealScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<ScratchView> {
    const { sessions, surprises, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing scratch-off');
    }
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'active') {
      throw new ConflictError('A scratch card is already waiting to be revealed');
    }
    const bank = await surprises.listSurprises();
    const surprise = pickNextSurprise(
      bank,
      session.surpriseId,
      this.dependencies.random ?? Math.random,
    );
    if (!surprise) {
      throw new ConflictError('Scratch surprises are not available yet');
    }
    await sessions.upsertSession(
      dealSurprise(session, surprise, input.userId, now, { cardType: 'shared_random' }),
    );
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Records the caller's scratched percent for the live card. Progress is
 * monotonic server-side — the max of what either phone reports — and only
 * changes are persisted and broadcast, so a busy finger does not flood
 * the partner's socket.
 */
export class ReportScratchProgress {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    percent: unknown;
    cells?: unknown;
    now?: Date;
  }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'active') {
      throw new ConflictError('No scratch card is waiting to be rubbed');
    }
    requireScratchTurn(session, input.userId);
    const reported = normalizeScratchPercent(input.percent);
    const incomingMask =
      input.cells === undefined ? session.scratchMask : normalizeScratchMask(input.cells);
    const scratchMask = unionScratchMask(session.scratchMask, incomingMask);
    const isCreator = input.userId === home.creatorId;
    const creatorScratchPercent = isCreator
      ? Math.max(session.creatorScratchPercent, reported)
      : session.creatorScratchPercent;
    const invitedScratchPercent = isCreator
      ? session.invitedScratchPercent
      : Math.max(session.invitedScratchPercent, reported);
    const percent = Math.max(session.scratchPercent, reported);
    const maskChanged = scratchMask.length !== session.scratchMask.length;
    if (
      percent !== session.scratchPercent ||
      creatorScratchPercent !== session.creatorScratchPercent ||
      invitedScratchPercent !== session.invitedScratchPercent ||
      maskChanged
    ) {
      await sessions.upsertSession({
        ...session,
        scratchPercent: percent,
        creatorScratchPercent,
        invitedScratchPercent,
        scratchMask,
        updatedAt: now,
      });
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}

/**
 * Reveals the surprise once at least half the foil is gone. Accepts the
 * caller's freshest percent (the server's stored max counts too), then
 * stamps the round exactly once.
 */
export class RevealScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; percent: unknown; now?: Date }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'revealed') {
      return views.viewFor(input.userId, now);
    }
    if (session.phase !== 'active') {
      throw new ConflictError('No scratch card is waiting to be revealed');
    }
    requireScratchTurn(session, input.userId);
    const reported = normalizeScratchPercent(input.percent);
    const percent = Math.max(session.scratchPercent, reported);
    if (percent < SCRATCH_RULES.revealPercent) {
      throw new ValidationError(
        `Scratch at least ${SCRATCH_RULES.revealPercent}% of the foil to reveal`,
      );
    }
    const isCreator = input.userId === home.creatorId;
    const revealed: ScratchSessionRecord = {
      ...session,
      phase: 'revealed',
      scratchPercent: percent,
      creatorScratchPercent: isCreator
        ? Math.max(session.creatorScratchPercent, reported)
        : session.creatorScratchPercent,
      invitedScratchPercent: isCreator
        ? session.invitedScratchPercent
        : Math.max(session.invitedScratchPercent, reported),
      revealedByUserId: input.userId,
      roundsPlayed: session.roundsPlayed + 1,
      updatedAt: now,
    };
    await sessions.upsertSession(revealed);
    if (revealed.surpriseText) {
      await sessions.insertReveal({
        id: randomUUID(),
        homeId: home.id,
        surpriseText: revealed.surpriseText,
        surpriseCategory: revealed.surpriseCategory,
        cardType: revealed.cardType,
        occasion: revealed.occasion,
        foilTheme: revealed.foilTheme,
        dealtByUserId: revealed.dealtByUserId,
        revealedByUserId: revealed.revealedByUserId,
        creatorScratchPercent: revealed.creatorScratchPercent,
        invitedScratchPercent: revealed.invitedScratchPercent,
        revealedAt: now,
        createdAt: now,
      });
    }
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Picks the foil colour for the live card; both phones share it. */
export class SetScratchFoil {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; foilTheme: unknown; now?: Date }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'revealed') {
      throw new ConflictError('Deal a new surprise before changing the foil');
    }
    const foilTheme = normalizeFoilTheme(input.foilTheme);
    if (foilTheme !== session.foilTheme) {
      await sessions.upsertSession({ ...session, foilTheme, updatedAt: now });
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live card back to the lobby; stats and foil stay. */
export class ResetScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'idle') {
      return views.viewFor(input.userId, now);
    }
    if (!canResetCard(session, input.userId)) {
      throw new AuthorizationError('This card cannot be reset yet');
    }
    const needsPartner = session.phase === 'active' && session.cardType !== 'partner_created';
    if (needsPartner && session.resetRequestedByUserId !== otherMemberId(home, input.userId)) {
      await sessions.upsertSession({
        ...session,
        resetRequestedByUserId: input.userId,
        updatedAt: now,
      });
      await broadcastViews(views, home, publisher, now);
      return views.viewFor(input.userId, now);
    }
    await sessions.upsertSession(idleLiveCard(session, now));
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Clears a revealed card back to the lobby so a new visit starts at home. */
export class FreshScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'revealed') {
      await sessions.upsertSession(idleLiveCard(session, now));
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}

export class GetScratch {
  constructor(
    private readonly dependencies: {
      views: ScratchViews;
      sessions: ScratchSessionRepository;
    },
  ) {}

  async execute(input: { userId: string; timezone?: unknown; now?: Date }): Promise<ScratchView> {
    const now = input.now ?? new Date();
    const home = await this.dependencies.views.requireHome(input.userId);
    const timezone = normalizeTimeZone(input.timezone);
    if (timezone) {
      const session = await loadSession(this.dependencies.sessions, home.id, now);
      if (session.timezone !== timezone) {
        await this.dependencies.sessions.upsertSession({
          ...session,
          timezone,
          updatedAt: now,
        });
      }
    }
    return this.dependencies.views.viewFor(input.userId, now);
  }
}

export class SetScratchBirthday {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; monthDay: unknown; now?: Date }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    const monthDay = normalizeMonthDay(input.monthDay);
    const next =
      input.userId === home.creatorId
        ? { ...session, creatorBirthday: monthDay, updatedAt: now }
        : { ...session, invitedBirthday: monthDay, updatedAt: now };
    await sessions.upsertSession(next);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Creates a private card for the other partner. The author cannot scratch it. */
export class CreatePartnerScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    message: unknown;
    category: unknown;
    foilTheme: unknown;
    now?: Date;
  }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    requireLinked(home);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'active') {
      throw new ConflictError('A scratch card is already waiting to be revealed');
    }
    const message = normalizeScratchMessage(input.message);
    const category = normalizeScratchCategory(input.category);
    const foilTheme = normalizeFoilTheme(input.foilTheme);
    const recipientUserId = otherMemberId(home, input.userId);
    await sessions.upsertSession(
      dealSurprise(
        session,
        { id: session.surpriseId ?? randomUUID(), text: message, category },
        input.userId,
        now,
        {
          cardType: 'partner_created',
          recipientUserId,
          foilTheme,
          surpriseText: message,
          surpriseCategory: category,
        },
      ),
    );
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Deals today's shared daily card once. Selection is deterministic per home and UTC day. */
export class DealDailyScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<ScratchView> {
    const { sessions, surprises, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    requireLinked(home);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'active') {
      throw new ConflictError('A scratch card is already waiting to be revealed');
    }
    const dailyKey = dayKeyInZone(now, session.timezone);
    if (session.lastDailyKey === dailyKey) {
      throw new ConflictError("Today's little surprise has already been dealt");
    }
    const bank = await surprises.listSurprises();
    const surprise = pickDeterministicSurprise(bank, `${home.id}:${dailyKey}`);
    if (!surprise) {
      throw new ConflictError('Scratch surprises are not available yet');
    }
    await sessions.upsertSession(
      dealSurprise(session, surprise, input.userId, now, {
        cardType: 'daily',
        dailyKey,
      }),
    );
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Deals an occasion card. Auto-available occasions still use the same deal path. */
export class DealOccasionScratch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; occasion: unknown; now?: Date }): Promise<ScratchView> {
    const { sessions, surprises, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    requireLinked(home);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'active') {
      throw new ConflictError('A scratch card is already waiting to be revealed');
    }
    const occasion = normalizeScratchOccasion(input.occasion);
    const bank = await surprises.listSurprises();
    const surprise = pickDeterministicSurprise(
      bank,
      `${home.id}:${occasion}:${dayKeyInZone(now, session.timezone)}`,
    );
    if (!surprise) {
      throw new ConflictError('Scratch surprises are not available yet');
    }
    await sessions.upsertSession(
      dealSurprise(session, surprise, input.userId, now, {
        cardType: 'occasion',
        occasion,
      }),
    );
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetScratchHistory {
  constructor(
    private readonly dependencies: {
      sessions: ScratchSessionRepository;
      views: ScratchViews;
    },
  ) {}

  async execute(input: { userId: string }): Promise<{ items: ScratchHistoryItem[] }> {
    const home = await this.dependencies.views.requireHome(input.userId);
    const rows = await this.dependencies.sessions.listReveals(home.id, 50);
    return {
      items: rows.map((row) => historyItemFor(row, input.userId, home)),
    };
  }
}

function historyItemFor(
  row: ScratchRevealRecord,
  userId: string,
  home: HomeRecord,
): ScratchHistoryItem {
  const yours = userId === home.creatorId ? row.creatorScratchPercent : row.invitedScratchPercent;
  const theirs = userId === home.creatorId ? row.invitedScratchPercent : row.creatorScratchPercent;
  return {
    id: row.id,
    surpriseText: row.surpriseText,
    surpriseCategory: row.surpriseCategory,
    cardType: row.cardType,
    occasion: row.occasion,
    foilTheme: row.foilTheme,
    dealtByMe: row.dealtByUserId === userId,
    revealedByMe: row.revealedByUserId === userId,
    youParticipated: yours > 0,
    partnerParticipated: theirs > 0,
    revealedAt: row.revealedAt.toISOString(),
  };
}
