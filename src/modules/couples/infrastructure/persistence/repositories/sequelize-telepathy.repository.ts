import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  TelepathyAnswerSlot,
  TelepathyDealtQuestion,
  TelepathyHistoryEntry,
  TelepathyMode,
  TelepathyPhase,
  TelepathyPromptRecord,
  TelepathySessionRecord,
} from '@/modules/couples/domain/telepathy';
import type {
  TelepathyPromptRepository,
  TelepathySessionRepository,
} from '@/modules/couples/domain/repositories/telepathy-repository';
import {
  TelepathyPromptModel,
  TelepathySessionModel,
  type TelepathyPromptRow,
  type TelepathySessionRow,
} from '@/modules/couples/infrastructure/persistence/models/telepathy.model';

function readOptions(value: unknown): string[] {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.filter((option): option is string => typeof option === 'string');
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function readQuestions(value: unknown): TelepathyDealtQuestion[] {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.flatMap(entry => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const row = entry as Record<string, unknown>;
    const options = readOptions(row.options);
    if (typeof row.questionId !== 'string' || typeof row.text !== 'string' || options.length !== 4) {
      return [];
    }
    return [
      {
        questionId: row.questionId,
        text: row.text,
        category: typeof row.category === 'string' ? row.category : '',
        options,
        surprise: row.surprise === true,
      },
    ];
  });
}

function readAnswers(value: unknown): TelepathyAnswerSlot[] {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.map(entry => {
    const row = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    return {
      a: typeof row.a === 'number' ? row.a : null,
      b: typeof row.b === 'number' ? row.b : null,
      aNext: row.aNext === true,
      bNext: row.bNext === true,
    };
  });
}

function readHistory(value: unknown): TelepathyHistoryEntry[] {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed.flatMap(entry => {
    if (!entry || typeof entry !== 'object') {
      return [];
    }
    const row = entry as Record<string, unknown>;
    if (typeof row.playedOn !== 'string') {
      return [];
    }
    const mode: TelepathyMode =
      row.mode === 'deep' || row.mode === 'fun' ? row.mode : 'daily';
    return [
      {
        playedOn: row.playedOn,
        mode,
        matched: count(row.matched),
        total: count(row.total),
        bestCategory: typeof row.bestCategory === 'string' ? row.bestCategory : '',
      },
    ];
  });
}

function promptToDomain(row: TelepathyPromptRow): TelepathyPromptRecord {
  return {
    id: row.id,
    text: row.text,
    category: row.category,
    options: readOptions(row.options),
    surprise: row.surprise === true,
  };
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

function sessionToDomain(row: TelepathySessionRow): TelepathySessionRecord {
  const phase: TelepathyPhase =
    row.phase === 'answering' || row.phase === 'revealed' || row.phase === 'finished'
      ? row.phase
      : 'idle';
  const mode: TelepathyMode =
    row.mode === 'deep' || row.mode === 'fun' ? row.mode : 'daily';
  return {
    homeId: row.homeId,
    phase,
    mode,
    currentIndex: count(row.currentIndex),
    questions: readQuestions(row.questions),
    answers: readAnswers(row.answers),
    roundsPlayed: count(row.roundsPlayed),
    matches: count(row.matches),
    currentStreak: count(row.currentStreak),
    bestStreak: count(row.bestStreak),
    dayStreak: count(row.dayStreak),
    lastPlayedOn: row.lastPlayedOn ?? null,
    history: readHistory(row.history),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeTelepathyPromptRepository implements TelepathyPromptRepository {
  async listPrompts(ctx?: PersistenceContext): Promise<TelepathyPromptRecord[]> {
    const rows = await TelepathyPromptModel.findAll({
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(row => promptToDomain(row.get()));
  }
}

export class SequelizeTelepathySessionRepository implements TelepathySessionRepository {
  async findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TelepathySessionRecord | null> {
    const row = await TelepathySessionModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? sessionToDomain(row.get()) : null;
  }

  async upsertSession(
    record: TelepathySessionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: TelepathySessionRow = {
      homeId: record.homeId,
      phase: record.phase,
      mode: record.mode,
      currentIndex: record.currentIndex,
      questions: record.questions,
      answers: record.answers,
      roundsPlayed: record.roundsPlayed,
      matches: record.matches,
      currentStreak: record.currentStreak,
      bestStreak: record.bestStreak,
      dayStreak: record.dayStreak,
      lastPlayedOn: record.lastPlayedOn,
      history: record.history,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await TelepathySessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await TelepathySessionModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await TelepathySessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
