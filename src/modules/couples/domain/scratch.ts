import { DomainException } from '@/shared/domain/domain-exception';

export const SCRATCH_RULES = {
  /** Half the foil rubbed away is enough to call the reveal. */
  revealPercent: 50,
  minPercent: 0,
  maxPercent: 100,
};

/**
 * What a client sees: idle with no card dealt, active while the foil is
 * still hiding the surprise, revealed once the foil is rubbed away.
 */
export type ScratchPhase = 'idle' | 'active' | 'revealed';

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
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  roundsPlayed: number;
  createdAt: Date;
  updatedAt: Date;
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
    dealtByUserId: null,
    revealedByUserId: null,
    roundsPlayed: 0,
    createdAt: now,
    updatedAt: now,
  };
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
      ? bank.filter(surprise => surprise.id !== lastSurpriseId)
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
