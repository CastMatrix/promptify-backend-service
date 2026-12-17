import { DomainException } from '@/shared/domain/domain-exception';

/** Questions dealt per round. */
export const TRIVIA_ROUND_SIZE = 5;

/** Options per seeded question. */
export const TRIVIA_OPTION_COUNT = 4;

/**
 * What a client sees: idle in the lobby, answering while picks are secret,
 * revealed once both answered, finished after the last reveal advanced.
 */
export type TriviaPhase = 'idle' | 'answering' | 'revealed' | 'finished';

/** One bank question as seeded (correctIndex stays on the server). */
export interface TriviaQuestionRecord {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  category: string;
}

/** One dealt question inside a round: options already shuffled for both phones. */
export interface RoundQuestion {
  questionId: string;
  prompt: string;
  category: string;
  options: string[];
  correctIndex: number;
}

/** Both partners' state for one dealt question. */
export interface QuestionAnswers {
  a: number | null;
  b: number | null;
  aNext: boolean;
  bNext: boolean;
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
    createdAt: now,
    updatedAt: now,
  };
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

/**
 * Deals one round: a random slice of the bank with each question's options
 * shuffled once, remembering where the correct answer landed.
 */
export function pickRoundQuestions(
  bank: readonly TriviaQuestionRecord[],
  random: () => number,
  roundSize: number = TRIVIA_ROUND_SIZE,
): RoundQuestion[] {
  return shuffledCopy(bank, random)
    .slice(0, roundSize)
    .map(question => {
      const order = shuffledCopy(
        question.options.map((_, optionIndex) => optionIndex),
        random,
      );
      return {
        questionId: question.id,
        prompt: question.prompt,
        category: question.category,
        options: order.map(optionIndex => question.options[optionIndex] ?? ''),
        correctIndex: order.indexOf(question.correctIndex),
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

/**
 * Correct-answer counts for the round so far. The current question only
 * counts once revealed (or finished, which keeps the last reveal visible);
 * while answering, its picks are still secret and unscored.
 */
export function roundScores(session: TriviaSessionRecord): { a: number; b: number } {
  const scores = { a: 0, b: 0 };
  session.questions.forEach((question, index) => {
    const answers = session.answers[index];
    if (!answers) {
      return;
    }
    const countable =
      index < session.currentIndex || session.phase !== 'answering';
    if (!countable) {
      return;
    }
    if (answers.a === question.correctIndex) {
      scores.a += 1;
    }
    if (answers.b === question.correctIndex) {
      scores.b += 1;
    }
  });
  return scores;
}
