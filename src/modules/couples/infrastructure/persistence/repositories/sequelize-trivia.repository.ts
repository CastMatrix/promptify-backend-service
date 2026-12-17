import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  QuestionAnswers,
  RoundQuestion,
  TriviaPhase,
  TriviaQuestionRecord,
  TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';
import type {
  TriviaQuestionRepository,
  TriviaSessionRepository,
} from '@/modules/couples/domain/repositories/trivia-repository';
import {
  TriviaQuestionModel,
  TriviaSessionModel,
  type TriviaQuestionRow,
  type TriviaSessionRow,
} from '@/modules/couples/infrastructure/persistence/models/trivia.model';

function questionToDomain(row: TriviaQuestionRow): TriviaQuestionRecord {
  const options = Array.isArray(row.options)
    ? row.options.filter((option): option is string => typeof option === 'string')
    : [];
  const correctIndex =
    Number.isInteger(row.correctIndex) && row.correctIndex >= 0 && row.correctIndex < options.length
      ? row.correctIndex
      : 0;
  return {
    id: row.id,
    prompt: row.prompt,
    options,
    correctIndex,
    category: row.category,
  };
}

function isRoundQuestion(value: unknown): value is RoundQuestion {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.questionId === 'string' &&
    typeof candidate.prompt === 'string' &&
    Array.isArray(candidate.options) &&
    candidate.options.every(option => typeof option === 'string') &&
    typeof candidate.correctIndex === 'number'
  );
}

function isQuestionAnswers(value: unknown): value is QuestionAnswers {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  const pick = (entry: unknown): boolean => entry === null || typeof entry === 'number';
  return pick(candidate.a) && pick(candidate.b);
}

function toRoundQuestion(value: RoundQuestion): RoundQuestion {
  return {
    questionId: value.questionId,
    prompt: value.prompt,
    category: typeof value.category === 'string' ? value.category : '',
    options: value.options,
    correctIndex: Number.isInteger(value.correctIndex) ? value.correctIndex : 0,
  };
}

function sessionToDomain(row: TriviaSessionRow): TriviaSessionRecord {
  const phase: TriviaPhase =
    row.phase === 'answering' || row.phase === 'revealed' || row.phase === 'finished'
      ? row.phase
      : 'idle';
  return {
    homeId: row.homeId,
    phase,
    currentIndex: Number.isInteger(row.currentIndex) && row.currentIndex >= 0 ? row.currentIndex : 0,
    questions: Array.isArray(row.questions) ? row.questions.filter(isRoundQuestion).map(toRoundQuestion) : [],
    answers: Array.isArray(row.answers) ? row.answers.filter(isQuestionAnswers) : [],
    roundsPlayed: Number.isInteger(row.roundsPlayed) && row.roundsPlayed >= 0 ? row.roundsPlayed : 0,
    aTotalScore: Number.isInteger(row.aTotalScore) && row.aTotalScore >= 0 ? row.aTotalScore : 0,
    bTotalScore: Number.isInteger(row.bTotalScore) && row.bTotalScore >= 0 ? row.bTotalScore : 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeTriviaQuestionRepository implements TriviaQuestionRepository {
  async listQuestions(ctx?: PersistenceContext): Promise<TriviaQuestionRecord[]> {
    const rows = await TriviaQuestionModel.findAll({
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(row => questionToDomain(row.get()));
  }
}

export class SequelizeTriviaSessionRepository implements TriviaSessionRepository {
  async findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TriviaSessionRecord | null> {
    const row = await TriviaSessionModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? sessionToDomain(row.get()) : null;
  }

  async upsertSession(
    record: TriviaSessionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: TriviaSessionRow = {
      homeId: record.homeId,
      phase: record.phase,
      currentIndex: record.currentIndex,
      questions: record.questions,
      answers: record.answers,
      roundsPlayed: record.roundsPlayed,
      aTotalScore: record.aTotalScore,
      bTotalScore: record.bTotalScore,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await TriviaSessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      // Keep the original creation time; only the session state moves.
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await TriviaSessionModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await TriviaSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
