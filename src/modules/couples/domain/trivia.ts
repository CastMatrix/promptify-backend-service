import { DomainException } from '@/shared/domain/domain-exception';

/** Questions dealt per round. */
export const TRIVIA_ROUND_SIZE = 5;

/** Options per seeded question. */
export const TRIVIA_OPTION_COUNT = 4;

export const TRIVIA_CATEGORIES = [
  'aboutMe',
  'ourStory',
  'memories',
  'thisOrThat',
  'love',
  'funny',
  'future',
  'surprise',
] as const;

export type TriviaCategory = (typeof TRIVIA_CATEGORIES)[number];

export type TriviaMode = 'daily' | 'battle' | 'memory' | 'category';

/**.
 * predict: one partner answers about themselves, the other guesses.
 * shared: both answer the same relationship question; a match is the win.
 * legacy: older bank rounds scored against a stored correct index.
 */
export type TriviaKind = 'predict' | 'shared' | 'legacy';

/**
 * What a client sees: idle in the lobby, answering while picks are secret,
 * revealed once both answered, finished after the last reveal advanced.
 */
export type TriviaPhase = 'idle' | 'answering' | 'revealed' | 'finished';

/** One bank question as seeded (legacy correctIndex stays on the server). */
export interface TriviaQuestionRecord {
  id: string;
  prompt: string;
  guessPrompt: string;
  options: string[];
  correctIndex: number;
  category: string;
  kind: TriviaKind;
  revealNote: string;
}

/** One dealt question inside a round: options already shuffled for both phones. */
export interface RoundQuestion {
  questionId: string;
  prompt: string;
  guessPrompt: string;
  category: string;
  options: string[];
  correctIndex: number;
  kind: TriviaKind;
  /** Who the predict question is about. Null for shared and legacy questions. */
  subject: 'a' | 'b' | null;
  revealNote: string;
}

/** Both partners' state for one dealt question. */
export interface QuestionAnswers {
  a: number | null;
  b: number | null;
  aNext: boolean;
  bNext: boolean;
}

export interface TriviaHistoryEntry {
  playedOn: string;
  mode: TriviaMode;
  category: string;
  aScore: number;
  bScore: number;
  matched: number;
  differed: number;
}

/**
 * The one live trivia session per home. Slot A is always the home creator
 * and slot B the invited member, so scores stay viewer-relative without
 * storing user ids here.
 */
export interface TriviaSessionRecord {
  homeId: string;
  phase: TriviaPhase;
  currentIndex: number;
  questions: RoundQuestion[];
  answers: QuestionAnswers[];
  roundsPlayed: number;
  aTotalScore: number;
  bTotalScore: number;
  mode: TriviaMode;
  category: string;
  streak: number;
  lastDailyOn: string | null;
  history: TriviaHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

/** The answers entry a freshly dealt question starts with. */
export function emptyQuestionAnswers(): QuestionAnswers {
  return { a: null, b: null, aNext: false, bNext: false };
}

export function emptyTriviaSession(homeId: string, now: Date): TriviaSessionRecord {
  return {
    homeId,
    phase: 'idle',
    currentIndex: 0,
    questions: [],
    answers: [],
    roundsPlayed: 0,
    aTotalScore: 0,
    bTotalScore: 0,
    mode: 'daily',
    category: '',
    streak: 0,
    lastDailyOn: null,
    history: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function previousUtcDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function readTriviaMode(value: unknown): TriviaMode {
  return value === 'battle' || value === 'memory' || value === 'category' ? value : 'daily';
}

export function readTriviaKind(value: unknown): TriviaKind {
  return value === 'predict' || value === 'shared' ? value : 'legacy';
}

export function isTriviaCategory(value: unknown): value is TriviaCategory {
  return typeof value === 'string' && (TRIVIA_CATEGORIES as readonly string[]).includes(value);
}

/** Fisher-Yates over a copy; `random` is injectable for deterministic tests. */
export function shuffledCopy<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(random() * (index + 1));
    const held = copy[index] as T;
    copy[index] = copy[swapWith] as T;
    copy[swapWith] = held;
  }
  return copy;
}

function bankForMode(
  bank: readonly TriviaQuestionRecord[],
  mode: TriviaMode,
  category: string,
): TriviaQuestionRecord[] {
  if (mode === 'battle') {
    const predict = bank.filter(question => question.kind === 'predict');
    return predict.length > 0 ? predict : [...bank];
  }
  if (mode === 'memory') {
    const memory = bank.filter(
      question =>
        question.kind === 'shared' ||
        question.category === 'memories' ||
        question.category === 'ourStory' ||
        question.category === 'future',
    );
    return memory.length > 0 ? memory : [...bank];
  }
  if (mode === 'category' && category) {
    const filtered = bank.filter(question => question.category === category);
    return filtered.length > 0 ? filtered : [...bank];
  }
  return [...bank];
}

/**
 * Deals one round from the bank. Daily rounds try to include one surprise
 * question, then fill from the rest. Predict questions alternate who they
 * are about so both partners get guessed.
 */
export function pickRoundQuestions(
  bank: readonly TriviaQuestionRecord[],
  random: () => number,
  roundSize: number = TRIVIA_ROUND_SIZE,
  mode: TriviaMode = 'daily',
  category: string = '',
): RoundQuestion[] {
  const pool = bankForMode(bank, mode, category);
  const surprise =
    mode === 'daily' ? pool.filter(question => question.category === 'surprise') : [];
  const rest = pool.filter(question => !surprise.includes(question));
  const picked: TriviaQuestionRecord[] = [];
  if (surprise.length > 0 && roundSize > 0) {
    const chosen = shuffledCopy(surprise, random)[0];
    if (chosen) {
      picked.push(chosen);
    }
  }
  for (const question of shuffledCopy(rest.length > 0 ? rest : pool, random)) {
    if (picked.length >= roundSize) {
      break;
    }
    if (!picked.some(entry => entry.id === question.id)) {
      picked.push(question);
    }
  }

  let predictIndex = 0;
  return shuffledCopy(picked, random)
    .slice(0, roundSize)
    .map(question => {
      const order = shuffledCopy(
        question.options.map((_, optionIndex) => optionIndex),
        random,
      );
      const kind = question.kind;
      const subject: 'a' | 'b' | null =
        kind === 'predict' ? (predictIndex++ % 2 === 0 ? 'a' : 'b') : null;
      return {
        questionId: question.id,
        prompt: question.prompt,
        guessPrompt: question.guessPrompt || question.prompt,
        category: question.category,
        options: order.map(optionIndex => question.options[optionIndex] ?? ''),
        correctIndex: order.indexOf(question.correctIndex),
        kind,
        subject,
        revealNote: question.revealNote,
      };
    });
}

/** An answer must be a whole option index of the current question. */
export function assertValidTriviaAnswer(optionIndex: unknown, optionCount: number): number {
  if (
    typeof optionIndex !== 'number' ||
    !Number.isInteger(optionIndex) ||
    optionIndex < 0 ||
    optionIndex >= optionCount
  ) {
    throw new DomainException(
      'INVALID_TRIVIA_ANSWER',
      `Answer must be an option index between 0 and ${optionCount - 1}`,
    );
  }
  return optionIndex;
}

/** Points and whether the two picks lined up, once a question is revealed. */
export function scoreQuestion(
  question: RoundQuestion,
  answers: QuestionAnswers,
): { a: number; b: number; matched: boolean } {
  if (answers.a === null || answers.b === null) {
    return { a: 0, b: 0, matched: false };
  }
  if (question.kind === 'legacy') {
    return {
      a: answers.a === question.correctIndex ? 1 : 0,
      b: answers.b === question.correctIndex ? 1 : 0,
      matched: answers.a === answers.b,
    };
  }
  if (question.kind === 'shared' || question.subject === null) {
    const matched = answers.a === answers.b;
    return { a: matched ? 1 : 0, b: matched ? 1 : 0, matched };
  }
  const subjectPick = question.subject === 'a' ? answers.a : answers.b;
  const guessPick = question.subject === 'a' ? answers.b : answers.a;
  const matched = subjectPick === guessPick;
  return {
    a: question.subject === 'b' && matched ? 1 : 0,
    b: question.subject === 'a' && matched ? 1 : 0,
    matched,
  };
}

/**
 * Scores for the round so far. The current question only counts once
 * revealed; while answering, its picks are still secret and unscored.
 */
export function roundScores(session: TriviaSessionRecord): { a: number; b: number } {
  const scores = { a: 0, b: 0 };
  session.questions.forEach((question, index) => {
    const answers = session.answers[index];
    if (!answers) {
      return;
    }
    const countable = index < session.currentIndex || session.phase !== 'answering';
    if (!countable) {
      return;
    }
    const points = scoreQuestion(question, answers);
    scores.a += points.a;
    scores.b += points.b;
  });
  return scores;
}

export function roundMatches(session: TriviaSessionRecord): { matched: number; differed: number } {
  let matched = 0;
  let differed = 0;
  session.questions.forEach((question, index) => {
    const answers = session.answers[index];
    if (!answers || answers.a === null || answers.b === null) {
      return;
    }
    const countable =
      session.phase === 'finished' ||
      index < session.currentIndex ||
      session.phase === 'revealed';
    if (!countable && index !== session.currentIndex) {
      return;
    }
    if (session.phase === 'answering' && index === session.currentIndex) {
      return;
    }
    if (scoreQuestion(question, answers).matched) {
      matched += 1;
    } else {
      differed += 1;
    }
  });
  return { matched, differed };
}

/** The option that counts as the truth on reveal, hidden until both answered. */
export function revealIndex(question: RoundQuestion, answers: QuestionAnswers): number | null {
  if (question.kind === 'legacy') {
    return question.correctIndex;
  }
  if (question.kind === 'predict' && question.subject) {
    return question.subject === 'a' ? answers.a : answers.b;
  }
  return answers.a;
}
