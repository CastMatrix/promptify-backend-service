import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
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

function promptToDomain(row: TelepathyPromptRow): TelepathyPromptRecord {
  return {
    id: row.id,
    text: row.text,
    category: row.category,
  };
}

function count(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function sessionToDomain(row: TelepathySessionRow): TelepathySessionRecord {
  const phase: TelepathyPhase =
    row.phase === 'answering' || row.phase === 'revealed' ? row.phase : 'idle';
  return {
    homeId: row.homeId,
    phase,
    promptId: row.promptId ?? null,
    promptText: row.promptText ?? null,
    promptCategory: row.promptCategory ?? '',
    entryA: row.entryA ?? null,
    entryB: row.entryB ?? null,
    aNext: row.aNext === true,
    bNext: row.bNext === true,
    roundsPlayed: count(row.roundsPlayed),
    matches: count(row.matches),
    currentStreak: count(row.currentStreak),
    bestStreak: count(row.bestStreak),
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
      promptId: record.promptId,
      promptText: record.promptText,
      promptCategory: record.promptCategory,
      entryA: record.entryA,
      entryB: record.entryB,
      aNext: record.aNext,
      bNext: record.bNext,
      roundsPlayed: record.roundsPlayed,
      matches: record.matches,
      currentStreak: record.currentStreak,
      bestStreak: record.bestStreak,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await TelepathySessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      // Keep the original creation time; only the session state moves.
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
