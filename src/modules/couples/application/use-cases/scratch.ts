import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  ScratchSessionRepository,
  ScratchSurpriseRepository,
} from '@/modules/couples/domain/repositories/scratch-repository';
import {
  SCRATCH_RULES,
  emptyScratchSession,
  normalizeFoilTheme,
  normalizeScratchPercent,
  pickNextSurprise,
  type FoilTheme,
  type ScratchPhase,
  type ScratchSessionRecord,
  type ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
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
  surpriseCategory: string;
  surpriseText: string | null;
  dealtByMe: boolean;
  revealedByMe: boolean;
  roundsPlayed: number;
}

function idleView(hasPartner: boolean): ScratchView {
  return {
    phase: 'idle',
    hasPartner,
    foilTheme: 'gold',
    scratchPercent: 0,
    surpriseCategory: '',
    surpriseText: null,
    dealtByMe: false,
    revealedByMe: false,
    roundsPlayed: 0,
  };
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

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, ScratchView>> {
    const { sessions } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptyScratchSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const revealed = stored.phase === 'revealed';
    const entries = members.map((memberId): readonly [string, ScratchView] => {
      const view: ScratchView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        foilTheme: stored.foilTheme,
        scratchPercent: stored.scratchPercent,
        surpriseCategory: stored.phase !== 'idle' ? stored.surpriseCategory : '',
        surpriseText: revealed ? stored.surpriseText : null,
        dealtByMe: stored.dealtByUserId === memberId,
        revealedByMe: revealed && stored.revealedByUserId === memberId,
        roundsPlayed: stored.roundsPlayed,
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
  return (
    (await sessions.findSessionByHomeId(homeId)) ?? emptyScratchSession(homeId, now)
  );
}

function dealSurprise(
  session: ScratchSessionRecord,
  surprise: ScratchSurpriseRecord,
  userId: string,
  now: Date,
): ScratchSessionRecord {
  return {
    ...session,
    phase: 'active',
    surpriseId: surprise.id,
    surpriseText: surprise.text,
    surpriseCategory: surprise.category,
    scratchPercent: 0,
    dealtByUserId: userId,
    revealedByUserId: null,
    updatedAt: now,
  };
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
    await sessions.upsertSession(dealSurprise(session, surprise, input.userId, now));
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
    now?: Date;
  }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'active') {
      throw new ConflictError('No scratch card is waiting to be rubbed');
    }
    const reported = normalizeScratchPercent(input.percent);
    const percent = Math.max(session.scratchPercent, reported);
    if (percent !== session.scratchPercent) {
      await sessions.upsertSession({ ...session, scratchPercent: percent, updatedAt: now });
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

  async execute(input: {
    userId: string;
    percent: unknown;
    now?: Date;
  }): Promise<ScratchView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'active') {
      throw new ConflictError('No scratch card is waiting to be revealed');
    }
    const reported = normalizeScratchPercent(input.percent);
    const percent = Math.max(session.scratchPercent, reported);
    if (percent < SCRATCH_RULES.revealPercent) {
      throw new ValidationError(
        `Scratch at least ${SCRATCH_RULES.revealPercent}% of the foil to reveal`,
      );
    }
    await sessions.upsertSession({
      ...session,
      phase: 'revealed',
      scratchPercent: percent,
      revealedByUserId: input.userId,
      roundsPlayed: session.roundsPlayed + 1,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Picks the foil colour for the live card; both phones share it. */
export class SetScratchFoil {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    foilTheme: unknown;
    now?: Date;
  }): Promise<ScratchView> {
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
    await sessions.upsertSession({
      ...session,
      phase: 'idle',
      surpriseId: null,
      surpriseText: null,
      surpriseCategory: '',
      scratchPercent: 0,
      dealtByUserId: null,
      revealedByUserId: null,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetScratch {
  constructor(private readonly dependencies: { views: ScratchViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<ScratchView> {
    return this.dependencies.views.viewFor(input.userId, input.now);
  }
}
