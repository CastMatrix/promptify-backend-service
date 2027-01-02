import { DomainException } from '@/shared/domain/domain-exception';

export const SCRATCH_RULES = {
  /** Half the foil rubbed away is enough to call the reveal. */
  revealPercent: 50,
  minPercent: 0,
  maxPercent: 100,
  /** Compact shared mask: 18×24 cells covering the card. */
  maskCols: 18,
  maskRows: 24,
};

export const SCRATCH_MASK_SIZE = SCRATCH_RULES.maskCols * SCRATCH_RULES.maskRows;

/**
 * What a client sees: idle with no card dealt, active while the foil is
 * still hiding the surprise, revealed once the foil is rubbed away.
 */
export type ScratchPhase = 'idle' | 'active' | 'revealed';

export type ScratchCardType = 'shared_random' | 'partner_created' | 'daily' | 'occasion';

export type ScratchOccasion = 'anniversary' | 'valentine' | 'birthday' | 'milestone' | 'memory';

export const SCRATCH_CARD_TYPES: readonly ScratchCardType[] = [
  'shared_random',
  'partner_created',
  'daily',
  'occasion',
];

export const SCRATCH_OCCASIONS: readonly ScratchOccasion[] = [
  'anniversary',
  'valentine',
  'birthday',
  'milestone',
  'memory',
];

export const SCRATCH_CATEGORIES = ['Sweet Notes', 'Little Dates', 'At-Home Treats'] as const;

export type ScratchCategory = (typeof SCRATCH_CATEGORIES)[number];

/** The foil colours a couple can pick for their scratch card. */
export type FoilTheme = 'gold' | 'silver' | 'rose';

export const FOIL_THEMES: readonly FoilTheme[] = ['gold', 'silver', 'rose'];

export function isFoilTheme(value: unknown): value is FoilTheme {
  return value === 'gold' || value === 'silver' || value === 'rose';
}

/** Validates a requested foil colour, defaulting garbage to an error. */
export function normalizeFoilTheme(value: unknown): FoilTheme {
  if (!isFoilTheme(value)) {
    throw new DomainException(
      'INVALID_SCRATCH_FOIL',
      `Foil must be one of: ${FOIL_THEMES.join(', ')}`,
    );
  }
  return value;
}

/** One bank surprise as seeded. */
export interface ScratchSurpriseRecord {
  id: string;
  text: string;
  category: string;
}

/**
 * The one live scratch card per home. `surpriseText` snapshots the dealt
 * surprise server-side; it is only exposed to clients in the revealed
 * view, so neither phone can peek before the foil is gone.
 */
export interface ScratchSessionRecord {
  homeId: string;
  phase: ScratchPhase;
  surpriseId: string | null;
  surpriseText: string | null;
  surpriseCategory: string;
  foilTheme: FoilTheme;
  scratchPercent: number;
  creatorScratchPercent: number;
  invitedScratchPercent: number;
  scratchMask: number[];
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  roundsPlayed: number;
  cardType: ScratchCardType;
  recipientUserId: string | null;
  occasion: ScratchOccasion | null;
  dailyKey: string | null;
  lastDailyKey: string | null;
  timezone: string | null;
  creatorBirthday: string | null;
  invitedBirthday: string | null;
  resetRequestedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** One revealed surprise kept after the live card is reset or replaced. */
export interface ScratchRevealRecord {
  id: string;
  homeId: string;
  surpriseText: string;
  surpriseCategory: string;
  cardType: ScratchCardType;
  occasion: ScratchOccasion | null;
  foilTheme: FoilTheme;
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  creatorScratchPercent: number;
  invitedScratchPercent: number;
  revealedAt: Date;
  createdAt: Date;
}

export function emptyScratchSession(homeId: string, now: Date): ScratchSessionRecord {
  return {
    homeId,
    phase: 'idle',
    surpriseId: null,
    surpriseText: null,
    surpriseCategory: '',
    foilTheme: 'gold',
    scratchPercent: 0,
    creatorScratchPercent: 0,
    invitedScratchPercent: 0,
    scratchMask: [],
    dealtByUserId: null,
    revealedByUserId: null,
    roundsPlayed: 0,
    cardType: 'shared_random',
    recipientUserId: null,
    occasion: null,
    dailyKey: null,
    lastDailyKey: null,
    timezone: null,
    creatorBirthday: null,
    invitedBirthday: null,
    resetRequestedByUserId: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function isScratchCardType(value: unknown): value is ScratchCardType {
  return (
    value === 'shared_random' ||
    value === 'partner_created' ||
    value === 'daily' ||
    value === 'occasion'
  );
}

export function isScratchOccasion(value: unknown): value is ScratchOccasion {
  return (
    value === 'anniversary' ||
    value === 'valentine' ||
    value === 'birthday' ||
    value === 'milestone' ||
    value === 'memory'
  );
}

export function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function normalizeTimeZone(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 64) {
    return null;
  }
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value }).format(new Date());
    return value;
  } catch {
    return null;
  }
}

/** Calendar day in the couple timezone, falling back to UTC. */
export function dayKeyInZone(now: Date, timeZone: string | null): string {
  const zone = normalizeTimeZone(timeZone) ?? 'UTC';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function normalizeMonthDay(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{2}-\d{2}$/.test(value)) {
    throw new DomainException('INVALID_SCRATCH_BIRTHDAY', 'Birthday must be MM-DD');
  }
  const month = Number(value.slice(0, 2));
  const day = Number(value.slice(3, 5));
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new DomainException('INVALID_SCRATCH_BIRTHDAY', 'Birthday must be a real month and day');
  }
  return value;
}

export function occasionForDay(
  now: Date,
  linkedAt: Date | null,
  timeZone: string | null = null,
  birthdays: readonly (string | null)[] = [],
): ScratchOccasion | null {
  const day = dayKeyInZone(now, timeZone);
  const monthDay = day.slice(5);
  if (monthDay === '02-14') {
    return 'valentine';
  }
  if (linkedAt && monthDay === dayKeyInZone(linkedAt, timeZone).slice(5)) {
    return 'anniversary';
  }
  if (birthdays.some((birthday) => birthday === monthDay)) {
    return 'birthday';
  }
  return null;
}

export function normalizeScratchMessage(value: unknown): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_SCRATCH_MESSAGE', 'Write a surprise message');
  }
  const text = value.trim();
  if (text.length < 1 || text.length > 80) {
    throw new DomainException(
      'INVALID_SCRATCH_MESSAGE',
      'Surprise messages must be between 1 and 80 characters',
    );
  }
  return text;
}

export function normalizeScratchCategory(value: unknown): ScratchCategory {
  if (typeof value !== 'string' || !SCRATCH_CATEGORIES.includes(value as ScratchCategory)) {
    throw new DomainException(
      'INVALID_SCRATCH_CATEGORY',
      `Category must be one of: ${SCRATCH_CATEGORIES.join(', ')}`,
    );
  }
  return value as ScratchCategory;
}

export function normalizeScratchOccasion(value: unknown): ScratchOccasion {
  if (!isScratchOccasion(value)) {
    throw new DomainException(
      'INVALID_SCRATCH_OCCASION',
      `Occasion must be one of: ${SCRATCH_OCCASIONS.join(', ')}`,
    );
  }
  return value;
}

export function canScratchCard(session: ScratchSessionRecord, userId: string): boolean {
  if (session.phase !== 'active') {
    return false;
  }
  if (session.cardType === 'partner_created') {
    return session.recipientUserId === userId;
  }
  return true;
}

export function pickDeterministicSurprise(
  bank: readonly ScratchSurpriseRecord[],
  seed: string,
): ScratchSurpriseRecord | null {
  if (bank.length === 0) {
    return null;
  }
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return bank[hash % bank.length] ?? null;
}

/**
 * Validates a client-reported scratched percent: a whole number in the
 * 0..100 range. The phone measures its own canvas; the server trusts the
 * measure but keeps progress monotonic (see the progress use-case).
 */
export function normalizeScratchPercent(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new DomainException('INVALID_SCRATCH_PERCENT', 'Scratch percent must be a whole number');
  }
  if (value < SCRATCH_RULES.minPercent || value > SCRATCH_RULES.maxPercent) {
    throw new DomainException(
      'INVALID_SCRATCH_PERCENT',
      `Scratch percent must be between ${SCRATCH_RULES.minPercent} and ${SCRATCH_RULES.maxPercent}`,
    );
  }
  return value;
}

/**
 * Validates an optional compact scratch mask. Cells are whole indices on
 * the shared 18×24 grid. Duplicates are dropped; unknown shapes fail.
 */
export function normalizeScratchMask(value: unknown): number[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new DomainException('INVALID_SCRATCH_MASK', 'Scratch mask must be a list of cells');
  }
  if (value.length > SCRATCH_MASK_SIZE) {
    throw new DomainException('INVALID_SCRATCH_MASK', 'Scratch mask is too large');
  }
  const cells = new Set<number>();
  for (const cell of value) {
    if (
      typeof cell !== 'number' ||
      !Number.isInteger(cell) ||
      cell < 0 ||
      cell >= SCRATCH_MASK_SIZE
    ) {
      throw new DomainException(
        'INVALID_SCRATCH_MASK',
        'Scratch mask cells must be whole grid indices',
      );
    }
    cells.add(cell);
  }
  return [...cells].sort((left, right) => left - right);
}

/** Unions two already-normalized masks into a sorted unique list. */
export function unionScratchMask(left: readonly number[], right: readonly number[]): number[] {
  return [...new Set([...left, ...right])].sort((a, b) => a - b);
}

/**
 * Deals the next surprise: a random bank entry that is not the one just
 * played (unless the bank has only that one). `random` is injectable for
 * deterministic tests.
 */
export function pickNextSurprise(
  bank: readonly ScratchSurpriseRecord[],
  lastSurpriseId: string | null,
  random: () => number,
): ScratchSurpriseRecord | null {
  const candidates =
    bank.length > 1 && lastSurpriseId
      ? bank.filter((surprise) => surprise.id !== lastSurpriseId)
      : [...bank];
  if (candidates.length === 0) {
    return null;
  }
  const index = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(random() * candidates.length)),
  );
  return candidates[index] ?? null;
}
