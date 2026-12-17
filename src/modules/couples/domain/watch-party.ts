import { DomainException } from '@/shared/domain/domain-exception';

/** Streaming services a couple can pick for a watch party night. */
export const WATCH_PLATFORMS = ['Netflix', 'JioHotstar', 'YouTube', 'Prime'] as const;

export type WatchPlatformName = (typeof WATCH_PLATFORMS)[number];

/** What a client sees: idle before the countdown, counting during it, playing once it elapses. */
export type WatchPartyPhase = 'idle' | 'counting' | 'playing';

/** The stored phase; `playing` is derived from `startsAt` so both phones flip together. */
export type StoredWatchPhase = 'idle' | 'counting';

/**
 * The shared watch-party session for one home. Slot A is always the home
 * creator and slot B the invited member, so each phone's ready flag stays
 * viewer-relative without storing user ids here.
 */
export interface WatchPartyStateRecord {
  homeId: string;
  platform: WatchPlatformName;
  title: string;
  aReady: boolean;
  bReady: boolean;
  phase: StoredWatchPhase;
  startsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const WATCH_PARTY_TITLE_MAX_LENGTH = 120;
export const WATCH_PARTY_COUNTDOWN_MS = 3000;

export function assertValidWatchShow(
  platform: unknown,
  title: unknown,
): { platform: WatchPlatformName; title: string } {
  if (
    typeof platform !== 'string' ||
    !(WATCH_PLATFORMS as readonly string[]).includes(platform)
  ) {
    throw new DomainException(
      'INVALID_WATCH_PLATFORM',
      `Watch platform must be one of: ${WATCH_PLATFORMS.join(', ')}`,
    );
  }
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  if (trimmedTitle.length > WATCH_PARTY_TITLE_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_WATCH_TITLE',
      `Show name must be at most ${WATCH_PARTY_TITLE_MAX_LENGTH} characters`,
    );
  }
  return { platform: platform as WatchPlatformName, title: trimmedTitle };
}

/** The phase a phone should render at `now`: a countdown whose start time passed is playing. */
export function deriveWatchPhase(
  record: WatchPartyStateRecord,
  now: Date,
): WatchPartyPhase {
  if (
    record.phase === 'counting' &&
    record.startsAt &&
    now.getTime() >= record.startsAt.getTime()
  ) {
    return 'playing';
  }
  return record.phase;
}

export function emptyWatchPartyState(
  homeId: string,
  now: Date,
): WatchPartyStateRecord {
  return {
    homeId,
    platform: 'Netflix',
    title: '',
    aReady: false,
    bReady: false,
    phase: 'idle',
    startsAt: null,
    createdAt: now,
    updatedAt: now,
  };
}
