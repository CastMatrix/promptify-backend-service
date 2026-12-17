import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { WatchPartyRepository } from '@/modules/couples/domain/repositories/watch-party-repository';
import {
  assertValidWatchShow,
  deriveWatchPhase,
  emptyWatchPartyState,
  WATCH_PARTY_COUNTDOWN_MS,
  type WatchPartyPhase,
  type WatchPartyStateRecord,
  type WatchPlatformName,
} from '@/modules/couples/domain/watch-party';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const WATCH_PARTY_UPDATE_EVENT = 'partner:watchparty:update';

/** Viewer-relative watch-party session: ready flags flip depending on which phone asks. */
export interface WatchPartyView {
  platform: WatchPlatformName;
  title: string;
  phase: WatchPartyPhase;
  startsAt: string | null;
  countdownMs: number;
  youReady: boolean;
  partnerReady: boolean;
}

/** Builds the viewer-relative watch-party views for a home. */
export class WatchPartyViews {
  constructor(
    private readonly dependencies: {
      parties: WatchPartyRepository;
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

  async viewFor(userId: string, now: Date = new Date()): Promise<WatchPartyView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return (
      views.get(userId) ?? {
        platform: 'Netflix',
        title: '',
        phase: 'idle',
        startsAt: null,
        countdownMs: WATCH_PARTY_COUNTDOWN_MS,
        youReady: false,
        partnerReady: false,
      }
    );
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, WatchPartyView>> {
    const { parties } = this.dependencies;
    const stored =
      (await parties.findStateByHomeId(home.id)) ?? emptyWatchPartyState(home.id, now);
    const phase = deriveWatchPhase(stored, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = members.map((memberId): readonly [string, WatchPartyView] => {
      const isCreator = memberId === home.creatorId;
      const view: WatchPartyView = {
        platform: stored.platform,
        title: stored.title,
        phase,
        startsAt: stored.startsAt ? stored.startsAt.toISOString() : null,
        countdownMs: WATCH_PARTY_COUNTDOWN_MS,
        youReady: isCreator ? stored.aReady : stored.bReady,
        partnerReady: isCreator
          ? home.invitedId
            ? stored.bReady
            : false
          : stored.aReady,
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: WatchPartyViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, WATCH_PARTY_UPDATE_EVENT, view);
  }
}

async function loadState(
  parties: WatchPartyRepository,
  homeId: string,
  now: Date,
): Promise<WatchPartyStateRecord> {
  return (await parties.findStateByHomeId(homeId)) ?? emptyWatchPartyState(homeId, now);
}

interface MutationDeps {
  parties: WatchPartyRepository;
  views: WatchPartyViews;
  publisher: RealtimePublisher;
}

/** Updates the picked platform/show. Locked while a countdown is running or playing. */
export class SetWatchShow {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    platform: string;
    title: string;
    now?: Date;
  }): Promise<WatchPartyView> {
    const show = assertValidWatchShow(input.platform, input.title);
    const { parties, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(parties, home.id, now);
    if (deriveWatchPhase(state, now) !== 'idle') {
      throw new ConflictError('Reset the watch party before changing the show');
    }
    await parties.upsertState({
      ...state,
      platform: show.platform,
      title: show.title,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Marks only the caller ready (or unmarks). Locked while the countdown runs. */
export class SetWatchReady {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    ready: boolean;
    now?: Date;
  }): Promise<WatchPartyView> {
    const { parties, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(parties, home.id, now);
    if (deriveWatchPhase(state, now) !== 'idle') {
      throw new ConflictError('Ready state is locked while the countdown runs');
    }
    const isCreator = input.userId === home.creatorId;
    await parties.upsertState({
      ...state,
      aReady: isCreator ? input.ready : state.aReady,
      bReady: isCreator ? state.bReady : input.ready,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Starts the shared countdown. The server stamps the moment both phones
 * should flip to playing, so the 3-2-1 lands together on both screens.
 */
export class StartWatchCountdown {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<WatchPartyView> {
    const { parties, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(parties, home.id, now);
    if (deriveWatchPhase(state, now) !== 'idle') {
      throw new ConflictError('The watch party already started');
    }
    if (!state.aReady || !state.bReady) {
      throw new ConflictError('Both partners need to be ready before the countdown starts');
    }
    await parties.upsertState({
      ...state,
      phase: 'counting',
      startsAt: new Date(now.getTime() + WATCH_PARTY_COUNTDOWN_MS),
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Back to idle so the couple can pick again. Ready flags stay for an instant replay. */
export class ResetWatchParty {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<WatchPartyView> {
    const { parties, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(parties, home.id, now);
    await parties.upsertState({
      ...state,
      phase: 'idle',
      startsAt: null,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetWatchParty {
  constructor(private readonly dependencies: { views: WatchPartyViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<WatchPartyView> {
    return this.dependencies.views.viewFor(input.userId, input.now);
  }
}
