import { randomUUID } from 'node:crypto';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { DecisionRepository } from '@/modules/couples/domain/repositories/decision-repository';
import {
  assertValidDecisionTitle,
  emptyDecisionState,
  type DecideAskKind,
  type DecisionStateRecord,
} from '@/modules/couples/domain/decision';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const DECIDE_UPDATE_EVENT = 'partner:decide:update';

/** One wheel slice as a specific member may see it. Partner titles stay null until revealed. */
export interface DecideIdeaView {
  id: string;
  title: string | null;
  mine: boolean;
  revealed: boolean;
  createdAt: string;
}

export interface DecideAskView {
  kind: DecideAskKind;
  byMe: boolean;
  accepted: boolean;
}

/** Viewer-relative roulette state: the same home, seen from each phone. */
export interface DecideView {
  ideas: DecideIdeaView[];
  ask: DecideAskView | null;
  lastWinnerId: string | null;
  spinRound: number;
}

/** Builds the viewer-relative decide views for a home. */
export class DecisionViews {
  constructor(
    private readonly dependencies: {
      decisions: DecisionRepository;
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

  async viewFor(userId: string): Promise<DecideView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home);
    return (
      views.get(userId) ?? { ideas: [], ask: null, lastWinnerId: null, spinRound: 0 }
    );
  }

  async viewsForHome(home: HomeRecord): Promise<Map<string, DecideView>> {
    const { decisions } = this.dependencies;
    const ideas = await decisions.listIdeasByHomeId(home.id);
    const state = await decisions.findStateByHomeId(home.id);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = members.map((memberId): readonly [string, DecideView] => {
      const view: DecideView = {
        ideas: ideas.map((idea) => {
          const mine = idea.userId === memberId;
          return {
            id: idea.id,
            title: mine || idea.revealedAt ? idea.title : null,
            mine,
            revealed: idea.revealedAt !== null,
            createdAt: idea.createdAt.toISOString(),
          };
        }),
        ask:
          state?.pendingKind && state.pendingByUserId
            ? {
                kind: state.pendingKind,
                byMe: state.pendingByUserId === memberId,
                accepted: state.accepted,
              }
            : null,
        lastWinnerId: state?.lastWinnerIdeaId ?? null,
        spinRound: state?.spinRound ?? 0,
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: DecisionViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
): Promise<void> {
  const memberViews = await views.viewsForHome(home);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, DECIDE_UPDATE_EVENT, view);
  }
}

async function loadState(
  decisions: DecisionRepository,
  homeId: string,
  now: Date,
): Promise<DecisionStateRecord> {
  return (await decisions.findStateByHomeId(homeId)) ?? emptyDecisionState(homeId, now);
}

interface MutationDeps {
  decisions: DecisionRepository;
  views: DecisionViews;
  publisher: RealtimePublisher;
}

/** Adds one of the caller's own secret ideas and syncs both phones. */
export class AddDecisionIdea {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    title: string;
    now?: Date;
  }): Promise<DecideView> {
    assertValidDecisionTitle(input.title);
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    await decisions.insertIdea({
      id: randomUUID(),
      homeId: home.id,
      userId: input.userId,
      title: input.title.trim(),
      revealedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Deletes one of the caller's own ideas. Other members' ideas look nonexistent. */
export class DeleteDecisionIdea {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    ideaId: string;
    now?: Date;
  }): Promise<DecideView> {
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const idea = await decisions.findIdeaById(input.ideaId);
    if (!idea || idea.homeId !== home.id || idea.userId !== input.userId) {
      throw new NotFoundError('Idea not found');
    }
    const now = input.now ?? new Date();
    await decisions.deleteIdeaById(idea.id);
    const state = await decisions.findStateByHomeId(home.id);
    if (state?.lastWinnerIdeaId === idea.id) {
      await decisions.upsertState(
        { ...state, lastWinnerIdeaId: null, updatedAt: now },
      );
    }
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/**
 * Opens (or pre-empts for reset) the shared ask. One pending ask at a time;
 * re-asking the same thing is a no-op so retries stay harmless.
 */
export class AskDecision {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    kind: DecideAskKind;
    now?: Date;
  }): Promise<DecideView> {
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(decisions, home.id, now);

    if (input.kind === 'spin') {
      if (state.pendingKind === 'spin' && state.pendingByUserId === input.userId) {
        return views.viewFor(input.userId);
      }
      if (state.pendingKind !== null) {
        throw new ConflictError('Another decision ask is already pending');
      }
    } else if (
      state.pendingKind === 'reset' &&
      state.pendingByUserId === input.userId
    ) {
      return views.viewFor(input.userId);
    }

    await decisions.upsertState({
      ...state,
      pendingKind: input.kind,
      pendingByUserId: input.userId,
      accepted: false,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** The other member agrees to the pending ask. Askers cannot accept their own ask. */
export class AcceptDecision {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<DecideView> {
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(decisions, home.id, now);
    if (!state.pendingKind || !state.pendingByUserId) {
      throw new ConflictError('There is no pending decision ask to accept');
    }
    if (state.pendingByUserId === input.userId) {
      throw new ConflictError('You cannot accept your own ask');
    }
    if (state.accepted) {
      return views.viewFor(input.userId);
    }
    await decisions.upsertState({ ...state, accepted: true, updatedAt: now });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/**
 * Settles a spin: the server picks the winner fairly, reveals its title to
 * both members, and advances the round so both phones animate the same spin.
 */
export class SpinDecision {
  constructor(
    private readonly dependencies: MutationDeps & {
      random?: () => number;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<DecideView> {
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(decisions, home.id, now);
    if (state.pendingKind !== 'spin' || !state.accepted) {
      throw new ConflictError('Spin needs an accepted ask first');
    }
    const ideas = await decisions.listIdeasByHomeId(home.id);
    if (ideas.length < 2) {
      throw new ConflictError('Add at least two ideas before spinning');
    }
    const random = this.dependencies.random ?? Math.random;
    const winner = ideas[Math.floor(random() * ideas.length) % ideas.length]!;
    if (!winner.revealedAt) {
      await decisions.markIdeaRevealed(winner.id, now);
    }
    await decisions.upsertState({
      ...state,
      pendingKind: null,
      pendingByUserId: null,
      accepted: false,
      lastWinnerIdeaId: winner.id,
      spinRound: state.spinRound + 1,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Settles an accepted reset ask: the winner clears, revealed titles stay revealed. */
export class ResetDecision {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<DecideView> {
    const { decisions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const state = await loadState(decisions, home.id, now);
    if (state.pendingKind !== 'reset' || !state.accepted) {
      throw new ConflictError('Reset needs an accepted ask first');
    }
    await decisions.upsertState({
      ...state,
      pendingKind: null,
      pendingByUserId: null,
      accepted: false,
      lastWinnerIdeaId: null,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class GetDecisionView {
  constructor(private readonly dependencies: { views: DecisionViews }) {}

  async execute(input: { userId: string }): Promise<DecideView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}
