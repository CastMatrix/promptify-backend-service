import { DomainException } from '@/shared/domain/domain-exception';

export const TELEPATHY_RULES = {
  /** Answers are one word (or a short phrase) — enough to think, not to essay. */
  maxEntryLength: 60,
  minEntryLength: 1,
};

/**
 * What a client sees: idle in the lobby, answering while entries are secret,
 * revealed once both partners answered.
 */
export type TelepathyPhase = 'idle' | 'answering' | 'revealed';

/** One bank prompt as seeded. */
export interface TelepathyPromptRecord {
  id: string;
  text: string;
  category: string;
}

/**
 * The one live telepathy session per home. Slot A is always the home creator
 * and slot B the invited member, so views stay viewer-relative without
 * storing user ids here. `promptText` snapshots the dealt prompt so both
 * phones see identical words.
 */
export interface TelepathySessionRecord {
  homeId: string;
  phase: TelepathyPhase;
  promptId: string | null;
  promptText: string | null;
  promptCategory: string;
  entryA: string | null;
  entryB: string | null;
  aNext: boolean;
  bNext: boolean;
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
  createdAt: Date;
  updatedAt: Date;
}

export function emptyTelepathySession(homeId: string, now: Date): TelepathySessionRecord {
  return {
    homeId,
    phase: 'idle',
    promptId: null,
    promptText: null,
    promptCategory: '',
    entryA: null,
    entryB: null,
    aNext: false,
    bNext: false,
    roundsPlayed: 0,
    matches: 0,
    currentStreak: 0,
    bestStreak: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Validates and tidies a submitted entry: trimmed, inner whitespace
 * collapsed to single spaces, length-bounded. The tidied form is what the
 * reveal shows; matching uses the looser `telepathyMatchKey`.
 */
export function normalizeTelepathyEntry(value: unknown): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_TELEPATHY_ENTRY', 'Answer must be text');
  }
  const display = value.trim().replace(/\s+/g, ' ');
  if (display.length < TELEPATHY_RULES.minEntryLength || display.length > TELEPATHY_RULES.maxEntryLength) {
    throw new DomainException(
      'INVALID_TELEPATHY_ENTRY',
      `Answer must be between ${TELEPATHY_RULES.minEntryLength} and ${TELEPATHY_RULES.maxEntryLength} characters`,
    );
  }
  return display;
}

/**
 * The forgiving comparison key for a match: case-folded, whitespace-folded,
 * trailing punctuation dropped, a leading article ("a mango" vs "mango")
 * ignored. Deliberately generous — the fun is in the reveal, not the typo.
 */
export function telepathyMatchKey(display: string): string {
  return display
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?,;:]+$/, '')
    .replace(/^(a|an|the)\s+/, '');
}

/** Two entries telepathically match when their forgiving keys agree. */
export function entriesMatch(a: string | null, b: string | null): boolean {
  if (!a || !b) {
    return false;
  }
  const keyA = telepathyMatchKey(a);
  return keyA.length > 0 && keyA === telepathyMatchKey(b);
}

/**
 * Deals the next prompt: a random bank entry that is not the prompt just
 * played (unless the bank has only that one). `random` is injectable for
 * deterministic tests.
 */
export function pickNextPrompt(
  bank: readonly TelepathyPromptRecord[],
  lastPromptId: string | null,
  random: () => number,
): TelepathyPromptRecord | null {
  const candidates =
    bank.length > 1 && lastPromptId
      ? bank.filter(prompt => prompt.id !== lastPromptId)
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
