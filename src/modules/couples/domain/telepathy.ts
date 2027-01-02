import { DomainException } from '@/shared/domain/domain-exception';

export const TELEPATHY_CATEGORIES = [
  'romance',
  'fun',
  'everyday',
  'future',
  'memories',
  'deep',
] as const;

export type TelepathyCategory = (typeof TELEPATHY_CATEGORIES)[number];
export type TelepathyMode = 'daily' | 'deep' | 'fun';
export type TelepathyPhase = 'idle' | 'answering' | 'revealed' | 'finished';

export const TELEPATHY_OPTION_COUNT = 4;

export const TELEPATHY_ROUND_SIZE: Record<TelepathyMode, number> = {
  daily: 5,
  deep: 10,
  fun: 5,
};

export interface TelepathyPromptRecord {
  id: string;
  text: string;
  category: string;
  options: string[];
  surprise: boolean;
}

export interface TelepathyDealtQuestion {
  questionId: string;
  text: string;
  category: string;
  options: string[];
  surprise: boolean;
}

export interface TelepathyAnswerSlot {
  a: number | null;
  b: number | null;
  aNext: boolean;
  bNext: boolean;
}

export interface TelepathyHistoryEntry {
  playedOn: string;
  mode: TelepathyMode;
  matched: number;
  total: number;
  bestCategory: string;
}

export interface TelepathySessionRecord {
  homeId: string;
  phase: TelepathyPhase;
  mode: TelepathyMode;
  currentIndex: number;
  questions: TelepathyDealtQuestion[];
  answers: TelepathyAnswerSlot[];
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
  dayStreak: number;
  lastPlayedOn: string | null;
  history: TelepathyHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export function emptyTelepathySession(
  homeId: string,
  now: Date,
): TelepathySessionRecord {
  return {
    homeId,
    phase: 'idle',
    mode: 'daily',
    currentIndex: 0,
    questions: [],
    answers: [],
    roundsPlayed: 0,
    matches: 0,
    currentStreak: 0,
    bestStreak: 0,
    dayStreak: 0,
    lastPlayedOn: null,
    history: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function emptyTelepathyAnswer(): TelepathyAnswerSlot {
  return { a: null, b: null, aNext: false, bNext: false };
}

export function readTelepathyCategory(
  value: unknown,
): TelepathyCategory | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (
    typeof value === 'string' &&
    (TELEPATHY_CATEGORIES as readonly string[]).includes(value)
  ) {
    return value as TelepathyCategory;
  }
  throw new DomainException(
    'INVALID_TELEPATHY_CATEGORY',
    'Choose a telepathy category',
  );
}

export function readTelepathyMode(value: unknown): TelepathyMode {
  if (value === 'deep' || value === 'fun' || value === 'daily') {
    return value;
  }
  if (value === undefined || value === null || value === '') {
    return 'daily';
  }
  throw new DomainException('INVALID_TELEPATHY_MODE', 'Choose a telepathy mode');
}

export function readTelepathyChoice(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value >= TELEPATHY_OPTION_COUNT
  ) {
    throw new DomainException(
      'INVALID_TELEPATHY_CHOICE',
      'Choose one of the four answers',
    );
  }
  return value;
}

export function choicesMatch(a: number | null, b: number | null): boolean {
  return a !== null && b !== null && a === b;
}

function shuffledCopy<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapWith = Math.min(
      index,
      Math.max(0, Math.floor(random() * (index + 1))),
    );
    const current = copy[index];
    const other = copy[swapWith];
    if (current !== undefined && other !== undefined) {
      copy[index] = other;
      copy[swapWith] = current;
    }
  }
  return copy;
}

function poolForMode(
  bank: readonly TelepathyPromptRecord[],
  mode: TelepathyMode,
): TelepathyPromptRecord[] {
  const ready = bank.filter(
    prompt => prompt.options.length === TELEPATHY_OPTION_COUNT,
  );
  if (mode === 'fun') {
    const fun = ready.filter(
      prompt => prompt.category === 'fun' || prompt.surprise,
    );
    return fun.length > 0 ? fun : ready;
  }
  if (mode === 'deep') {
    const deep = ready.filter(prompt =>
      ['romance', 'deep', 'future', 'memories'].includes(prompt.category),
    );
    return deep.length > 0 ? deep : ready;
  }
  return ready;
}

/** Deals one telepathy round. Daily rounds try to include one surprise. */
export function pickTelepathyRound(
  bank: readonly TelepathyPromptRecord[],
  mode: TelepathyMode,
  random: () => number,
  category: TelepathyCategory | null = null,
): TelepathyDealtQuestion[] {
  const pool = category
    ? bank.filter(
        prompt =>
          prompt.options.length === TELEPATHY_OPTION_COUNT &&
          prompt.category === category,
      )
    : poolForMode(bank, mode);
  const size = Math.min(
    category ? TELEPATHY_ROUND_SIZE.daily : TELEPATHY_ROUND_SIZE[mode],
    pool.length,
  );
  const picked: TelepathyPromptRecord[] = [];
  const surprises = pool.filter(prompt => prompt.surprise);
  if (mode !== 'deep' && surprises.length > 0 && size > 0) {
    const chosen = shuffledCopy(surprises, random)[0];
    if (chosen) {
      picked.push(chosen);
    }
  }
  for (const prompt of shuffledCopy(pool, random)) {
    if (picked.length >= size) {
      break;
    }
    if (!picked.some(entry => entry.id === prompt.id)) {
      picked.push(prompt);
    }
  }
  return shuffledCopy(picked, random).map(prompt => ({
    questionId: prompt.id,
    text: prompt.text,
    category: prompt.category,
    options: [...prompt.options],
    surprise: prompt.surprise,
  }));
}

export function dailyTelepathyPrompt(
  bank: readonly TelepathyPromptRecord[],
  day: string,
): TelepathyPromptRecord | null {
  const ready = bank.filter(
    prompt => prompt.options.length === TELEPATHY_OPTION_COUNT,
  );
  if (ready.length === 0) {
    return null;
  }
  let hash = 0;
  for (const char of day) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return ready[hash % ready.length] ?? null;
}

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function previousUtcDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function bestTelepathyCategory(
  questions: readonly TelepathyDealtQuestion[],
  answers: readonly TelepathyAnswerSlot[],
): string {
  const scores = new Map<string, number>();
  questions.forEach((question, index) => {
    const slot = answers[index];
    if (slot && choicesMatch(slot.a, slot.b)) {
      scores.set(question.category, (scores.get(question.category) ?? 0) + 1);
    }
  });
  let best = '';
  let bestScore = 0;
  for (const [category, score] of scores) {
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

export function telepathyQuoteKey(matched: number, total: number): string {
  if (total > 0 && matched === total) {
    return 'alike';
  }
  if (total > 0 && matched * 2 >= total) {
    return 'close';
  }
  return 'discover';
}
