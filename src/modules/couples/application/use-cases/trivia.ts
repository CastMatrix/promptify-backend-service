import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TriviaQuestionRepository,
  TriviaSessionRepository,
} from '@/modules/couples/domain/repositories/trivia-repository';
import {
  assertValidTriviaAnswer,
  emptyQuestionAnswers,
  emptyTriviaSession,
  pickRoundQuestions,
  roundScores,
  TRIVIA_ROUND_SIZE,
  type QuestionAnswers,
  type TriviaPhase,
  type TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const TRIVIA_UPDATE_EVENT = 'partner:trivia:update';

/**
 * Viewer-relative trivia session. The correct answer and the partner's pick
 * only appear once the current question is revealed, so neither phone can
 * see them early; scores flip depending on which member asks.
 */
export interface TriviaView {
  phase: TriviaPhase;
  hasPartner: boolean;
  currentIndex: number;
  totalQuestions: number;
  question: { prompt: string; category: string; options: string[] } | null;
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
}

/** Builds the viewer-relative trivia views for a home. */
export class TriviaViews {
  constructor(
    private readonly dependencies: {
      sessions: TriviaSessionRepository;
      couples: CoupleRepository;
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
    return (
      views.get(userId) ?? {
        phase: 'idle',
        hasPartner: Boolean(home.invitedId),
        currentIndex: 0,
        totalQuestions: 0,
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
      }
    );
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, TriviaView>> {
    const { sessions } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptyTriviaSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const scores = roundScores(stored);
    const revealed = stored.phase === 'revealed' || stored.phase === 'finished';
    const question = stored.questions[stored.currentIndex] ?? null;
    const answers: QuestionAnswers =
      stored.answers[stored.currentIndex] ?? emptyQuestionAnswers();
    const entries = members.map((memberId): readonly [string, TriviaView] => {
      const isCreator = memberId === home.creatorId;
      const view: TriviaView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        currentIndex: stored.currentIndex,
        totalQuestions: stored.questions.length,
        question:
          stored.phase !== 'idle' && question
            ? {
                prompt: question.prompt,
                category: question.category,
                options: question.options,
              }
            : null,
        correctIndex: revealed && question ? question.correctIndex : null,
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

/** Deals a fresh round of random questions from the seeded bank. */
export class StartTriviaRound {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<TriviaView> {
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
    const bank = await questions.listQuestions();
    if (bank.length === 0) {
      throw new ConflictError('Trivia questions are not available yet');
    }
    const dealt = pickRoundQuestions(
      bank,
      this.dependencies.random ?? Math.random,
      Math.min(TRIVIA_ROUND_SIZE, bank.length),
    );
    await sessions.upsertSession({
      ...session,
      phase: 'answering',
      currentIndex: 0,
      questions: dealt,
      answers: dealt.map(() => emptyQuestionAnswers()),
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/**
 * Locks in the caller's secret pick for the current question. When both
 * partners are in, the question reveals and correct picks join the
 * all-time totals exactly once, at that reveal moment.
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
    await sessions.upsertSession({
      ...session,
      phase: revealed ? 'revealed' : session.phase,
      answers,
      aTotalScore:
        session.aTotalScore + (revealed && updated.a === question.correctIndex ? 1 : 0),
      bTotalScore:
        session.bTotalScore + (revealed && updated.b === question.correctIndex ? 1 : 0),
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Marks the caller ready to move on; both ready advances (or finishes) the round. */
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
    await sessions.upsertSession({
      ...session,
      phase: bothNext ? (isLast ? 'finished' : 'answering') : session.phase,
      currentIndex: bothNext && !isLast ? session.currentIndex + 1 : session.currentIndex,
      answers,
      roundsPlayed: session.roundsPlayed + (bothNext && isLast ? 1 : 0),
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live round back to the lobby; all-time totals stay. */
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

export class GetTrivia {
  constructor(private readonly dependencies: { views: TriviaViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<TriviaView> {
    return this.dependencies.views.viewFor(input.userId, input.now);
  }
}
