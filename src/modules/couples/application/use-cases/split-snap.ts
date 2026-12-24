import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { SplitSnapSessionRepository } from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  SPLIT_SNAP_RULES,
  bothSplitSnapSubmitted,
  emptySplitSnapSession,
  isSplitSnapWindowOpen,
  normalizeSplitSnapKey,
  splitSnapSecondsLeft,
  type SplitSnapPhase,
  type SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const SPLIT_SNAP_UPDATE_EVENT = 'partner:split-snap:update';

/**
 * Viewer-relative split-snap window. Your own photos appear as soon as
 * you post; the partner's photos stay hidden until both have posted or
 * the two-minute window ends.
 */
export interface SplitSnapView {
  phase: SplitSnapPhase;
  hasPartner: boolean;
  secondsLeft: number;
  windowEndsAt: string | null;
  youSubmitted: boolean;
  partnerSubmitted: boolean;
  yourFrontUrl: string | null;
  yourBackUrl: string | null;
  partnerFrontUrl: string | null;
  partnerBackUrl: string | null;
  startedByMe: boolean;
  partnerMissed: boolean;
  roundsPlayed: number;
}

type ResolveMediaUrl = (key: string) => Promise<string | null>;

function idleView(hasPartner: boolean): SplitSnapView {
  return {
    phase: 'idle',
    hasPartner,
    secondsLeft: 0,
    windowEndsAt: null,
    youSubmitted: false,
    partnerSubmitted: false,
    yourFrontUrl: null,
    yourBackUrl: null,
    partnerFrontUrl: null,
    partnerBackUrl: null,
    startedByMe: false,
    partnerMissed: false,
    roundsPlayed: 0,
  };
}

async function signed(
  resolveMediaUrl: ResolveMediaUrl,
  key: string | null,
): Promise<string | null> {
  if (!key) {
    return null;
  }
  return resolveMediaUrl(key);
}

/** Builds the viewer-relative split-snap views for a home. */
export class SplitSnapViews {
  constructor(
    private readonly dependencies: {
      sessions: SplitSnapSessionRepository;
      couples: CoupleRepository;
      resolveMediaUrl: ResolveMediaUrl;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<SplitSnapView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? idleView(Boolean(home.invitedId));
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, SplitSnapView>> {
    const { sessions, resolveMediaUrl } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptySplitSnapSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const revealed = stored.phase === 'revealed';
    const entries: Array<readonly [string, SplitSnapView]> = [];
    for (const memberId of members) {
      const isCreator = memberId === home.creatorId;
      const yourFront = isCreator ? stored.aFrontKey : stored.bFrontKey;
      const yourBack = isCreator ? stored.aBackKey : stored.bBackKey;
      const yourAt = isCreator ? stored.aSubmittedAt : stored.bSubmittedAt;
      const partnerFront = isCreator ? stored.bFrontKey : stored.aFrontKey;
      const partnerBack = isCreator ? stored.bBackKey : stored.aBackKey;
      const partnerAt = isCreator ? stored.bSubmittedAt : stored.aSubmittedAt;
      const youSubmitted = yourAt !== null;
      const partnerSubmitted = partnerAt !== null;
      const view: SplitSnapView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        secondsLeft: splitSnapSecondsLeft(stored, now),
        windowEndsAt: stored.windowEndsAt ? stored.windowEndsAt.toISOString() : null,
        youSubmitted,
        partnerSubmitted,
        yourFrontUrl: youSubmitted ? await signed(resolveMediaUrl, yourFront) : null,
        yourBackUrl: youSubmitted ? await signed(resolveMediaUrl, yourBack) : null,
        partnerFrontUrl:
          revealed && partnerSubmitted ? await signed(resolveMediaUrl, partnerFront) : null,
        partnerBackUrl:
          revealed && partnerSubmitted ? await signed(resolveMediaUrl, partnerBack) : null,
        startedByMe: stored.startedByUserId === memberId,
        partnerMissed: revealed && !partnerSubmitted,
        roundsPlayed: stored.roundsPlayed,
      };
      entries.push([memberId, view] as const);
    }
    return new Map(entries);
  }
}

async function broadcastViews(
  views: SplitSnapViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, SPLIT_SNAP_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: SplitSnapSessionRepository,
  homeId: string,
  now: Date,
): Promise<SplitSnapSessionRecord> {
  return (
    (await sessions.findSessionByHomeId(homeId)) ?? emptySplitSnapSession(homeId, now)
  );
}

/**
 * If the stored window has run out, persist the reveal once. Returns
 * whether the session changed so callers can broadcast.
 */
async function expireIfNeeded(
  sessions: SplitSnapSessionRepository,
  session: SplitSnapSessionRecord,
  now: Date,
): Promise<{ session: SplitSnapSessionRecord; changed: boolean }> {
  if (session.phase !== 'open' || isSplitSnapWindowOpen(session, now)) {
    return { session, changed: false };
  }
  const revealed: SplitSnapSessionRecord = {
    ...session,
    phase: 'revealed',
    roundsPlayed: session.roundsPlayed + 1,
    updatedAt: now,
  };
  await sessions.upsertSession(revealed);
  return { session: revealed, changed: true };
}

interface MutationDeps {
  sessions: SplitSnapSessionRepository;
  views: SplitSnapViews;
  publisher: RealtimePublisher;
}

/** Opens a two-minute capture window for both partners. */
export class StartSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing split-snap');
    }
    const now = input.now ?? new Date();
    let session = await loadSession(sessions, home.id, now);
    const expired = await expireIfNeeded(sessions, session, now);
    session = expired.session;
    if (session.phase === 'open') {
      throw new ConflictError('A split-snap window is already open');
    }
    const ends = new Date(now.getTime() + SPLIT_SNAP_RULES.windowSeconds * 1000);
    await sessions.upsertSession({
      ...session,
      phase: 'open',
      windowStartedAt: now,
      windowEndsAt: ends,
      startedByUserId: input.userId,
      aFrontKey: null,
      aBackKey: null,
      aSubmittedAt: null,
      bFrontKey: null,
      bBackKey: null,
      bSubmittedAt: null,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Locks in the caller's rear + front photos for the open window. When
 * both partners have posted, the window reveals immediately.
 */
export class SubmitSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    frontKey: unknown;
    backKey: unknown;
    now?: Date;
  }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    let session = await loadSession(sessions, home.id, now);
    const expired = await expireIfNeeded(sessions, session, now);
    session = expired.session;
    if (expired.changed) {
      await broadcastViews(views, home, publisher, now);
    }
    if (session.phase !== 'open' || !isSplitSnapWindowOpen(session, now)) {
      throw new ConflictError('The split-snap window is closed');
    }
    const isCreator = input.userId === home.creatorId;
    if ((isCreator ? session.aSubmittedAt : session.bSubmittedAt) !== null) {
      throw new ConflictError('You already posted this split-snap');
    }
    const frontKey = normalizeSplitSnapKey(input.frontKey, 'frontKey');
    const backKey = normalizeSplitSnapKey(input.backKey, 'backKey');
    if (
      !mediaKeyBelongsTo(frontKey, home.id, 'snap-photo') ||
      !mediaKeyBelongsTo(backKey, home.id, 'snap-photo')
    ) {
      throw new ValidationError('Photos must be uploaded for this home');
    }
    const updated: SplitSnapSessionRecord = {
      ...session,
      aFrontKey: isCreator ? frontKey : session.aFrontKey,
      aBackKey: isCreator ? backKey : session.aBackKey,
      aSubmittedAt: isCreator ? now : session.aSubmittedAt,
      bFrontKey: isCreator ? session.bFrontKey : frontKey,
      bBackKey: isCreator ? session.bBackKey : backKey,
      bSubmittedAt: isCreator ? session.bSubmittedAt : now,
      updatedAt: now,
    };
    if (bothSplitSnapSubmitted(updated)) {
      updated.phase = 'revealed';
      updated.roundsPlayed = session.roundsPlayed + 1;
    }
    await sessions.upsertSession(updated);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live window back to idle; stats stay. */
export class ResetSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    await sessions.upsertSession({
      ...session,
      phase: 'idle',
      windowStartedAt: null,
      windowEndsAt: null,
      startedByUserId: null,
      aFrontKey: null,
      aBackKey: null,
      aSubmittedAt: null,
      bFrontKey: null,
      bBackKey: null,
      bSubmittedAt: null,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetSplitSnap {
  constructor(
    private readonly dependencies: MutationDeps,
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    const expired = await expireIfNeeded(sessions, session, now);
    if (expired.changed) {
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}
