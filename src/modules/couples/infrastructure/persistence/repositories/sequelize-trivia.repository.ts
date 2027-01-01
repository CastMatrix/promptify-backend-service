import { randomUUID } from 'node:crypto';

import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  QuestionAnswers,
  RoundQuestion,
  TriviaHistoryEntry,
  TriviaPhase,
  TriviaQuestionRecord,
  TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';
import { readTriviaKind, readTriviaMode } from '@/modules/couples/domain/trivia';
import type {
  TriviaQuestionRepository,
  TriviaSessionRepository,
} from '@/modules/couples/domain/repositories/trivia-repository';
import {
  TriviaCustomQuestionModel,
  TriviaQuestionModel,
  TriviaSessionModel,
  type TriviaCustomQuestionRow,
  type TriviaQuestionRow,
  type TriviaSessionRow,
} from '@/modules/couples/infrastructure/persistence/models/trivia.model';

function readOptions(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((option): option is string => typeof option === 'string')
    : [];
}

function questionToDomain(row: TriviaQuestionRow): TriviaQuestionRecord {
  const options = readOptions(row.options);
  const correctIndex =
    Number.isInteger(row.correctIndex) && row.correctIndex >= 0 && row.correctIndex < options.length
      ? row.correctIndex
      : 0;
  return {
    id: row.id,
    prompt: row.prompt,
    guessPrompt: row.guessPrompt || row.prompt,
    options,
    correctIndex,
    category: row.category,
    kind: readTriviaKind(row.kind),
    revealNote: row.revealNote ?? '',
  };
}

function customToDomain(row: TriviaCustomQuestionRow): TriviaQuestionRecord {
  return {
    id: row.id,
    prompt: row.prompt,
    guessPrompt: row.guessPrompt || row.prompt,
    options: readOptions(row.options),
    correctIndex: 0,
    category: row.category,
    kind: 'predict',
    revealNote: row.revealNote ?? '',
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
  const kind = readTriviaKind(value.kind);
  return {
    questionId: value.questionId,
    prompt: value.prompt,
    guessPrompt: typeof value.guessPrompt === 'string' ? value.guessPrompt : value.prompt,
    category: typeof value.category === 'string' ? value.category : '',
    options: value.options,
    correctIndex: Number.isInteger(value.correctIndex) ? value.correctIndex : 0,
    kind: value.kind ? kind : 'legacy',
    subject: value.subject === 'a' || value.subject === 'b' ? value.subject : null,
    revealNote: typeof value.revealNote === 'string' ? value.revealNote : '',
  };
}

function readHistory(value: unknown): TriviaHistoryEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap(entry => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const row = entry as Record<string, unknown>;
    if (typeof row.playedOn !== 'string') {
      return [];
    }
    return [
      {
        playedOn: row.playedOn,
        mode: readTriviaMode(row.mode),
        category: typeof row.category === 'string' ? row.category : '',
        aScore: typeof row.aScore === 'number' ? row.aScore : 0,
        bScore: typeof row.bScore === 'number' ? row.bScore : 0,
        matched: typeof row.matched === 'number' ? row.matched : 0,
        differed: typeof row.differed === 'number' ? row.differed : 0,
      },
    ];
  });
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
    mode: readTriviaMode(row.mode),
    category: typeof row.category === 'string' ? row.category : '',
    streak: Number.isInteger(row.streak) && row.streak >= 0 ? row.streak : 0,
    lastDailyOn: typeof row.lastDailyOn === 'string' ? row.lastDailyOn : null,
    history: readHistory(row.history),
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

  async listCustomQuestions(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TriviaQuestionRecord[]> {
    const rows = await TriviaCustomQuestionModel.findAll({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(row => customToDomain(row.get()));
  }

  async addCustomQuestion(
    input: {
      homeId: string;
      prompt: string;
      guessPrompt: string;
      options: string[];
      category: string;
      revealNote: string;
    },
    ctx?: PersistenceContext,
  ): Promise<TriviaQuestionRecord> {
    const now = new Date();
    const row = await TriviaCustomQuestionModel.create(
      {
        id: randomUUID(),
        homeId: input.homeId,
        prompt: input.prompt,
        guessPrompt: input.guessPrompt,
        options: input.options,
        category: input.category,
        revealNote: input.revealNote,
        createdAt: now,
        updatedAt: now,
      },
      { transaction: unwrapTransaction(ctx) },
    );
    return customToDomain(row.get());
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
      mode: record.mode,
      category: record.category,
      streak: record.streak,
      lastDailyOn: record.lastDailyOn,
      history: record.history,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await TriviaSessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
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
