import { DomainException } from '@/shared/domain/domain-exception';

export const SPLIT_SNAP_THEMES = [
  'smile',
  'currentView',
  'eating',
  'remindsUs',
  'sky',
  'hands',
  'morning',
  'togetherThing',
] as const;

/** Preset prompts from {@link SPLIT_SNAP_THEMES}, or `custom` with {@link themeLabel}. */
export const SPLIT_SNAP_THEME_IDS = [...SPLIT_SNAP_THEMES, 'custom'] as const;

export type SplitSnapSelectableThemeId = (typeof SPLIT_SNAP_THEME_IDS)[number];

export type SplitSnapThemeId = (typeof SPLIT_SNAP_THEMES)[number];
export type SplitSnapCamera = 'front' | 'back';

/**
 * What a client sees: idle before today's snap is opened, open while one
 * or both partners still owe a photo, revealed once both photos are in.
 * The wait has no clock. A partner can add their photo hours later.
 */
export type SplitSnapPhase = 'idle' | 'open' | 'revealed';

/** The one live split-snap round per home. Slot A is the home creator. */
export interface SplitSnapSessionRecord {
  homeId: string;
  phase: SplitSnapPhase;
  windowStartedAt: Date | null;
  windowEndsAt: Date | null;
  startedByUserId: string | null;
  themeId: string | null;
  themeLabel: string | null;
  challengeDate: string | null;
  aMediaKey: string | null;
  aCamera: SplitSnapCamera | null;
  aFrontKey: string | null;
  aBackKey: string | null;
  aSubmittedAt: Date | null;
  bMediaKey: string | null;
  bCamera: SplitSnapCamera | null;
  bFrontKey: string | null;
  bBackKey: string | null;
  bSubmittedAt: Date | null;
  roundsPlayed: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SplitSnapMemoryRecord {
  id: string;
  homeId: string;
  themeId: string;
  themeLabel: string | null;
  challengeDate: string;
  aMediaKey: string;
  aCamera: SplitSnapCamera;
  bMediaKey: string;
  bCamera: SplitSnapCamera;
  revealedAt: Date;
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
    themeId: null,
    themeLabel: null,
    challengeDate: null,
    aMediaKey: null,
    aCamera: null,
    aFrontKey: null,
    aBackKey: null,
    aSubmittedAt: null,
    bMediaKey: null,
    bCamera: null,
    bFrontKey: null,
    bBackKey: null,
    bSubmittedAt: null,
    roundsPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/** UTC calendar day shared by both partners, including long-distance homes. */
export function splitSnapChallengeDate(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function splitSnapThemeForDate(challengeDate: string): SplitSnapThemeId {
  const day = Date.parse(`${challengeDate}T00:00:00.000Z`);
  const yearStart = Date.UTC(Number(challengeDate.slice(0, 4)), 0, 0);
  const dayOfYear = Math.floor((day - yearStart) / 86_400_000);
  const index = ((dayOfYear % SPLIT_SNAP_THEMES.length) + SPLIT_SNAP_THEMES.length) % SPLIT_SNAP_THEMES.length;
  return SPLIT_SNAP_THEMES[index] ?? 'smile';
}

export function isSplitSnapThemeId(value: string): value is SplitSnapThemeId {
  return (SPLIT_SNAP_THEMES as readonly string[]).includes(value);
}

export function isSplitSnapSelectableThemeId(
  value: string,
): value is SplitSnapSelectableThemeId {
  return (SPLIT_SNAP_THEME_IDS as readonly string[]).includes(value);
}

export function normalizeSplitSnapCustomTheme(value: unknown): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_SPLIT_SNAP_THEME', 'customTheme must be text');
  }
  const text = value.trim().replace(/\s+/g, ' ');
  if (text.length < 3 || text.length > 80) {
    throw new DomainException(
      'INVALID_SPLIT_SNAP_THEME',
      'customTheme must be 3 to 80 characters',
    );
  }
  return text;
}

export function resolveSplitSnapStartTheme(input: {
  themeId: unknown;
  customTheme: unknown;
  challengeDate: string;
}): { themeId: SplitSnapSelectableThemeId; themeLabel: string | null } {
  const custom =
    typeof input.customTheme === 'string' && input.customTheme.trim().length > 0
      ? normalizeSplitSnapCustomTheme(input.customTheme)
      : null;
  if (custom) {
    return { themeId: 'custom', themeLabel: custom };
  }
  if (
    typeof input.themeId === 'string' &&
    isSplitSnapSelectableThemeId(input.themeId) &&
    input.themeId !== 'custom'
  ) {
    return { themeId: input.themeId, themeLabel: null };
  }
  const daily = splitSnapThemeForDate(input.challengeDate);
  return { themeId: daily, themeLabel: null };
}

export function bothSplitSnapSubmitted(session: SplitSnapSessionRecord): boolean {
  return session.aSubmittedAt !== null && session.bSubmittedAt !== null;
}

export function splitSnapPhotoKey(
  mediaKey: string | null,
  legacyFrontKey: string | null,
): string | null {
  return mediaKey ?? legacyFrontKey;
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

export function normalizeSplitSnapCamera(value: unknown): SplitSnapCamera {
  if (value === 'front' || value === 'back') {
    return value;
  }
  throw new DomainException('INVALID_SPLIT_SNAP_CAMERA', 'camera must be front or back');
}

export function isAnniversaryChallenge(
  challengeDate: string,
  linkedAt: Date | null,
): boolean {
  if (!linkedAt) {
    return false;
  }
  return challengeDate.slice(5) === linkedAt.toISOString().slice(5, 10);
}
