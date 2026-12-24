import { DomainException } from '@/shared/domain/domain-exception';

export const SPLIT_SNAP_RULES = {
  /** Both partners have two minutes to capture after the window opens. */
  windowSeconds: 120,
};

/**
 * What a client sees: idle with no window, open while the two-minute
 * capture is running, revealed once both posted or the window ended.
 */
export type SplitSnapPhase = 'idle' | 'open' | 'revealed';

/** The one live split-snap window per home. Slot A is the home creator. */
export interface SplitSnapSessionRecord {
  homeId: string;
  phase: SplitSnapPhase;
  windowStartedAt: Date | null;
  windowEndsAt: Date | null;
  startedByUserId: string | null;
  aFrontKey: string | null;
  aBackKey: string | null;
  aSubmittedAt: Date | null;
  bFrontKey: string | null;
  bBackKey: string | null;
  bSubmittedAt: Date | null;
  roundsPlayed: number;
  createdAt: Date;
  updatedAt: Date;
}

export function emptySplitSnapSession(homeId: string, now: Date): SplitSnapSessionRecord {
  return {
    homeId,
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
    roundsPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** True while the stored window is still inside its two-minute span. */
export function isSplitSnapWindowOpen(
  session: SplitSnapSessionRecord,
  now: Date,
): boolean {
  return (
    session.phase === 'open' &&
    session.windowEndsAt !== null &&
    now.getTime() < session.windowEndsAt.getTime()
  );
}

/** Seconds remaining in an open window, floored at zero. */
export function splitSnapSecondsLeft(
  session: SplitSnapSessionRecord,
  now: Date,
): number {
  if (!isSplitSnapWindowOpen(session, now) || !session.windowEndsAt) {
    return 0;
  }
  return Math.max(
    0,
    Math.ceil((session.windowEndsAt.getTime() - now.getTime()) / 1000),
  );
}

export function bothSplitSnapSubmitted(session: SplitSnapSessionRecord): boolean {
  return session.aSubmittedAt !== null && session.bSubmittedAt !== null;
}

/**
 * Validates a submitted media key: a non-empty storage key. Home and
 * purpose membership is checked in the use-case against the live home.
 */
export function normalizeSplitSnapKey(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_SPLIT_SNAP_KEY', `${field} must be text`);
  }
  const key = value.trim();
  if (key.length < 8 || key.length > 512) {
    throw new DomainException(
      'INVALID_SPLIT_SNAP_KEY',
      `${field} must be a media key`,
    );
  }
  return key;
}
