import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TriviaQuestionRepository,
  TriviaSessionRepository,
} from '@/modules/couples/domain/repositories/trivia-repository';
import {
  assertValidTriviaAnswer,
  emptyQuestionAnswers,
  emptyTriviaSession,
  isTriviaCategory,
  pickRoundQuestions,
  previousUtcDay,
  readTriviaMode,
  revealIndex,
  roundMatches,
  roundScores,
  scoreQuestion,
  TRIVIA_OPTION_COUNT,
  TRIVIA_ROUND_SIZE,
  utcDay,
  type QuestionAnswers,
  type RoundQuestion,
  type TriviaHistoryEntry,
  type TriviaKind,
  type TriviaMode,
  type TriviaPhase,
  type TriviaQuestionRecord,
  type TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const TRIVIA_UPDATE_EVENT = 'partner:trivia:update';

export interface TriviaHistoryView {
  playedOn: string;
  mode: TriviaMode;
  category: string;
  yourScore: number;
  partnerScore: number;
  matched: number;
  differed: number;
}

/**
 * Viewer-relative trivia session. Picks stay hidden until both partners
 * have answered. Predict questions show a different prompt to the person
 * the question is about and to the partner who is guessing.
 */
export interface TriviaView {
  phase: TriviaPhase;
  hasPartner: boolean;
  currentIndex: number;
  totalQuestions: number;
  mode: TriviaMode;
  category: string;
  question: {
    prompt: string;
    category: string;
    options: string[];
    kind: TriviaKind;
    role: 'subject' | 'guesser' | 'shared';
  } | null;
  correctIndex: number | null;
  yourAnswer: number | null;
  partnerAnswer: number | null;
  partnerAnswered: boolean;
  youAnswered: boolean;
  youNext: boolean;
  partnerNext: boolean;
  yourScore: number;
  partnerScore: number;
  yourTotalScore: number;
  partnerTotalScore: number;
  roundsPlayed: number;
  streak: number;
  dailyDone: boolean;
  matched: boolean | null;
  revealNote: string | null;
  matchedCount: number;
  differedCount: number;
  customCount: number;
  customQuestions: TriviaCustomQuestionView[];
  history: TriviaHistoryView[];
}

export interface TriviaCustomQuestionView {
  id: string;
  prompt: string;
  options: string[];
}

function emptyView(hasPartner: boolean): TriviaView {
  return {
    phase: 'idle',
    hasPartner,
    currentIndex: 0,
    totalQuestions: 0,
    mode: 'daily',
    category: '',
    question: null,
    correctIndex: null,
    yourAnswer: null,
    partnerAnswer: null,
    partnerAnswered: false,
    youAnswered: false,
    youNext: false,
    partnerNext: false,
    yourScore: 0,
    partnerScore: 0,
    yourTotalScore: 0,
    partnerTotalScore: 0,
    roundsPlayed: 0,
    streak: 0,
    dailyDone: false,
    matched: null,
    revealNote: null,
    matchedCount: 0,
    differedCount: 0,
    customCount: 0,
    customQuestions: [],
    history: [],
  };
}

function roleFor(
  question: RoundQuestion,
  isCreator: boolean,
): 'subject' | 'guesser' | 'shared' {
  if (question.kind !== 'predict' || !question.subject) {
    return 'shared';
  }
  const subjectIsYou = question.subject === 'a' ? isCreator : !isCreator;
  return subjectIsYou ? 'subject' : 'guesser';
}

function historyFor(entries: TriviaHistoryEntry[], isCreator: boolean): TriviaHistoryView[] {
  return entries.map(entry => ({
    playedOn: entry.playedOn,
    mode: entry.mode,
    category: entry.category,
    yourScore: isCreator ? entry.aScore : entry.bScore,
    partnerScore: isCreator ? entry.bScore : entry.aScore,
    matched: entry.matched,
    differed: entry.differed,
  }));
}

/** Builds the viewer-relative trivia views for a home. */
export class TriviaViews {
  constructor(
    private readonly dependencies: {
      sessions: TriviaSessionRepository;
      couples: CoupleRepository;
      questions: TriviaQuestionRepository;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<TriviaView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? emptyView(Boolean(home.invitedId));
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, TriviaView>> {
    const { sessions, questions } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptyTriviaSession(home.id, now);
    const custom = await questions.listCustomQuestions(home.id);
    const customQuestions = custom.map(question => ({
      id: question.id,
      prompt: question.prompt,
      options: question.options,
    }));
    const customCount = customQuestions.length;
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const scores = roundScores(stored);
    const matches = roundMatches(stored);
    const revealed = stored.phase === 'revealed' || stored.phase === 'finished';
    const question = stored.questions[stored.currentIndex] ?? null;
    const answers: QuestionAnswers =
      stored.answers[stored.currentIndex] ?? emptyQuestionAnswers();
    const currentMatch =
      revealed && question ? scoreQuestion(question, answers).matched : null;
    const entries = members.map((memberId): readonly [string, TriviaView] => {
      const isCreator = memberId === home.creatorId;
      const role = question ? roleFor(question, isCreator) : 'shared';
      const view: TriviaView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        currentIndex: stored.currentIndex,
        totalQuestions: stored.questions.length,
        mode: stored.mode,
        category: stored.category,
        question:
          stored.phase !== 'idle' && question
            ? {
                prompt: role === 'guesser' ? question.guessPrompt : question.prompt,
                category: question.category,
                options: question.options,
                kind: question.kind,
                role,
              }
            : null,
        correctIndex: revealed && question ? revealIndex(question, answers) : null,
        yourAnswer: isCreator ? answers.a : answers.b,
        partnerAnswer: revealed ? (isCreator ? answers.b : answers.a) : null,
        partnerAnswered: isCreator ? answers.b !== null : answers.a !== null,
        youAnswered: isCreator ? answers.a !== null : answers.b !== null,
        youNext: revealed && (isCreator ? answers.aNext : answers.bNext),
        partnerNext: revealed && (isCreator ? answers.bNext : answers.aNext),
        yourScore: isCreator ? scores.a : scores.b,
        partnerScore: isCreator ? scores.b : scores.a,
        yourTotalScore: isCreator ? stored.aTotalScore : stored.bTotalScore,
        partnerTotalScore: isCreator ? stored.bTotalScore : stored.aTotalScore,
        roundsPlayed: stored.roundsPlayed,
        streak: stored.streak,
        dailyDone: stored.lastDailyOn === utcDay(now),
        matched: currentMatch,
        revealNote: revealed && question?.revealNote ? question.revealNote : null,
        matchedCount: matches.matched,
        differedCount: matches.differed,
        customCount,
        customQuestions,
        history: historyFor(stored.history, isCreator),
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: TriviaViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, TRIVIA_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: TriviaSessionRepository,
  homeId: string,
  now: Date,
): Promise<TriviaSessionRecord> {
  return (
    (await sessions.findSessionByHomeId(homeId)) ?? emptyTriviaSession(homeId, now)
  );
}

interface MutationDeps {
  sessions: TriviaSessionRepository;
  questions: TriviaQuestionRepository;
  views: TriviaViews;
  publisher: RealtimePublisher;
  random?: () => number;
}

async function loadBank(
  questions: TriviaQuestionRepository,
  homeId: string,
): Promise<TriviaQuestionRecord[]> {
  const [bank, custom] = await Promise.all([
    questions.listQuestions(),
    questions.listCustomQuestions(homeId),
  ]);
  return [...custom, ...bank];
}

/** Deals a fresh round for the chosen mode. */
export class StartTriviaRound {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    mode?: unknown;
    category?: unknown;
    now?: Date;
  }): Promise<TriviaView> {
    const { sessions, questions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing trivia');
    }
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase === 'answering' || session.phase === 'revealed') {
      throw new ConflictError('A trivia round is already in progress');
    }
    const mode = readTriviaMode(input.mode);
    const category =
      mode === 'category' && isTriviaCategory(input.category) ? input.category : '';
    if (mode === 'category' && !category) {
      throw new ValidationError('Choose a trivia category');
    }
    const bank = await loadBank(questions, home.id);
    if (bank.length === 0) {
      throw new ConflictError('Trivia questions are not available yet');
    }
    const dealt = pickRoundQuestions(
      bank,
      this.dependencies.random ?? Math.random,
      Math.min(TRIVIA_ROUND_SIZE, bank.length),
      mode,
      category,
    );
    if (dealt.length === 0) {
      throw new ConflictError('Trivia questions are not available yet');
    }
    await sessions.upsertSession({
      ...session,
      phase: 'answering',
      currentIndex: 0,
      questions: dealt,
      answers: dealt.map(() => emptyQuestionAnswers()),
      mode,
      category,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Locks in the caller's secret pick. When both partners are in, the
 * question reveals and points are added once.
 */
export class AnswerTrivia {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    optionIndex: number;
    now?: Date;
  }): Promise<TriviaView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    const question = session.questions[session.currentIndex];
    const current = session.answers[session.currentIndex];
    if (session.phase !== 'answering' || !question || !current) {
      throw new ConflictError('No question is waiting for an answer');
    }
    const slot = input.userId === home.creatorId ? 'a' : 'b';
    if (current[slot] !== null) {
      throw new ConflictError('You already answered this question');
    }
    const picked = assertValidTriviaAnswer(input.optionIndex, question.options.length);
    const updated: QuestionAnswers = { ...current, [slot]: picked };
    const answers = session.answers.map((entry, index) =>
      index === session.currentIndex ? updated : entry,
    );
    const revealed = updated.a !== null && updated.b !== null;
    const points = revealed ? scoreQuestion(question, updated) : { a: 0, b: 0 };
    await sessions.upsertSession({
      ...session,
      phase: revealed ? 'revealed' : session.phase,
      answers,
      aTotalScore: session.aTotalScore + points.a,
      bTotalScore: session.bTotalScore + points.b,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Marks the caller ready to move on; both ready advances or finishes the round. */
export class NextTrivia {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TriviaView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    const current = session.answers[session.currentIndex];
    if (session.phase !== 'revealed' || !current) {
      throw new ConflictError('Answers reveal before moving on');
    }
    const slot = input.userId === home.creatorId ? 'a' : 'b';
    const updated: QuestionAnswers = { ...current, [`${slot}Next`]: true };
    const answers = session.answers.map((entry, index) =>
      index === session.currentIndex ? updated : entry,
    );
    const bothNext = updated.aNext && updated.bNext;
    const isLast = session.currentIndex >= session.questions.length - 1;
    const finished = bothNext && isLast;
    const scores = roundScores({ ...session, answers, phase: 'revealed' });
    const matches = roundMatches({
      ...session,
      answers,
      phase: finished ? 'finished' : 'revealed',
    });
    const today = utcDay(now);
    let streak = session.streak;
    let lastDailyOn = session.lastDailyOn;
    if (finished && session.mode === 'daily' && session.lastDailyOn !== today) {
      streak = session.lastDailyOn === previousUtcDay(today) ? session.streak + 1 : 1;
      lastDailyOn = today;
    }
    const history = finished
      ? [
          {
            playedOn: today,
            mode: session.mode,
            category: session.category,
            aScore: scores.a,
            bScore: scores.b,
            matched: matches.matched,
            differed: matches.differed,
          },
          ...session.history,
        ].slice(0, 12)
      : session.history;
    await sessions.upsertSession({
      ...session,
      phase: bothNext ? (isLast ? 'finished' : 'answering') : session.phase,
      currentIndex: bothNext && !isLast ? session.currentIndex + 1 : session.currentIndex,
      answers,
      roundsPlayed: session.roundsPlayed + (finished ? 1 : 0),
      streak,
      lastDailyOn,
      history,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live round back to the lobby; totals, streak, and history stay. */
export class ResetTrivia {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TriviaView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    await sessions.upsertSession({
      ...session,
      phase: 'idle',
      currentIndex: 0,
      questions: [],
      answers: [],
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class CreateTriviaQuestion {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    prompt: string;
    options: string[];
    now?: Date;
  }): Promise<TriviaView> {
    const { questions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing trivia');
    }
    const prompt = input.prompt.trim();
    const options = input.options.map(option => option.trim()).filter(Boolean);
    if (prompt.length < 4 || prompt.length > 180) {
      throw new ValidationError('Write a question between 4 and 180 characters');
    }
    if (options.length !== TRIVIA_OPTION_COUNT || new Set(options).size !== options.length) {
      throw new ValidationError('Add four different answers');
    }
    await questions.addCustomQuestion({
      homeId: home.id,
      prompt,
      guessPrompt: prompt,
      options,
      category: 'aboutMe',
      revealNote: 'A question the two of you wrote.',
    });
    const now = input.now ?? new Date();
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetTrivia {
  constructor(private readonly dependencies: { views: TriviaViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<TriviaView> {
    return this.dependencies.views.viewFor(input.userId, input.now);
  }
}
