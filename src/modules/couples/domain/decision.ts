import { DomainException } from '@/shared/domain/domain-exception';

/** One secret idea added by a member; its title is revealed only when the wheel lands on it. */
export interface DecisionIdeaRecord {
  id: string;
  homeId: string;
  /** The member who added the idea. */
  userId: string;
  title: string;
  revealedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DecideAskKind = 'spin' | 'reset';

/**
 * The shared roulette state for a home: at most one pending ask at a time,
 * plus the latest spin outcome both phones animate from.
 */
export interface DecisionStateRecord {
  homeId: string;
  pendingKind: DecideAskKind | null;
  pendingByUserId: string | null;
  accepted: boolean;
  lastWinnerIdeaId: string | null;
  /** Increments on every settled spin so clients can spot a fresh round. */
  spinRound: number;
  createdAt: Date;
  updatedAt: Date;
}

export const DECISION_TITLE_MAX_LENGTH = 120;

export function assertValidDecisionTitle(title: unknown): asserts title is string {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  if (!trimmed || trimmed.length > DECISION_TITLE_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_DECISION_TITLE',
      `Idea text must be between 1 and ${DECISION_TITLE_MAX_LENGTH} characters`,
    );
  }
}

export function emptyDecisionState(homeId: string, now: Date): DecisionStateRecord {
  return {
    homeId,
    pendingKind: null,
    pendingByUserId: null,
    accepted: false,
    lastWinnerIdeaId: null,
    spinRound: 0,
    createdAt: now,
    updatedAt: now,
  };
}
