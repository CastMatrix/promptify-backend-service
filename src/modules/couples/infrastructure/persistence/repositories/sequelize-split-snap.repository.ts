import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  SplitSnapCamera,
  SplitSnapMemoryRecord,
  SplitSnapPhase,
  SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type {
  SplitSnapMemoryRepository,
  SplitSnapSessionRepository,
} from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  SplitSnapMemoryModel,
  SplitSnapSessionModel,
  SplitSnapVaultModel,
  type SplitSnapMemoryRow,
  type SplitSnapSessionRow,
} from '@/modules/couples/infrastructure/persistence/models/split-snap.model';

function count(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function camera(value: string | null): SplitSnapCamera | null {
  return value === 'front' || value === 'back' ? value : null;
}

function requiredCamera(value: string): SplitSnapCamera {
  return value === 'front' ? 'front' : 'back';
}

function dateOnly(value: string | Date | null): string | null {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return value.slice(0, 10);
}

function sessionToDomain(row: SplitSnapSessionRow): SplitSnapSessionRecord {
  const phase: SplitSnapPhase =
    row.phase === 'open' || row.phase === 'revealed' ? row.phase : 'idle';
  return {
    homeId: row.homeId,
    phase,
    windowStartedAt: row.windowStartedAt ?? null,
    windowEndsAt: row.windowEndsAt ?? null,
    startedByUserId: row.startedByUserId ?? null,
    themeId: row.themeId ?? null,
    themeLabel: row.themeLabel ?? null,
    challengeDate: dateOnly(row.challengeDate),
    aMediaKey: row.aMediaKey ?? null,
    aCamera: camera(row.aCamera),
    aFrontKey: row.aFrontKey ?? null,
    aBackKey: row.aBackKey ?? null,
    aSubmittedAt: row.aSubmittedAt ?? null,
    bMediaKey: row.bMediaKey ?? null,
    bCamera: camera(row.bCamera),
    bFrontKey: row.bFrontKey ?? null,
    bBackKey: row.bBackKey ?? null,
    bSubmittedAt: row.bSubmittedAt ?? null,
    roundsPlayed: count(row.roundsPlayed),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function memoryToDomain(row: SplitSnapMemoryRow): SplitSnapMemoryRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    themeId: row.themeId,
    themeLabel: row.themeLabel ?? null,
    challengeDate: dateOnly(row.challengeDate) ?? row.challengeDate,
    aMediaKey: row.aMediaKey,
    aCamera: requiredCamera(row.aCamera),
    bMediaKey: row.bMediaKey,
    bCamera: requiredCamera(row.bCamera),
    revealedAt: row.revealedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeSplitSnapSessionRepository implements SplitSnapSessionRepository {
  async findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SplitSnapSessionRecord | null> {
    const row = await SplitSnapSessionModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? sessionToDomain(row.get()) : null;
  }

  async upsertSession(
    record: SplitSnapSessionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: SplitSnapSessionRow = {
      homeId: record.homeId,
      phase: record.phase,
      windowStartedAt: record.windowStartedAt,
      windowEndsAt: record.windowEndsAt,
      startedByUserId: record.startedByUserId,
      themeId: record.themeId,
      themeLabel: record.themeLabel,
      challengeDate: record.challengeDate,
      aMediaKey: record.aMediaKey,
      aCamera: record.aCamera,
      aFrontKey: record.aFrontKey,
      aBackKey: record.aBackKey,
      aSubmittedAt: record.aSubmittedAt,
      bMediaKey: record.bMediaKey,
      bCamera: record.bCamera,
      bFrontKey: record.bFrontKey,
      bBackKey: record.bBackKey,
      bSubmittedAt: record.bSubmittedAt,
      roundsPlayed: record.roundsPlayed,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await SplitSnapSessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await SplitSnapSessionModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await SplitSnapSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}

export class SequelizeSplitSnapMemoryRepository implements SplitSnapMemoryRepository {
  async create(record: SplitSnapMemoryRecord, ctx?: PersistenceContext): Promise<void> {
    await SplitSnapMemoryModel.create(record, { transaction: unwrapTransaction(ctx) });
  }

  async findById(
    memoryId: string,
    ctx?: PersistenceContext,
  ): Promise<SplitSnapMemoryRecord | null> {
    const row = await SplitSnapMemoryModel.findByPk(memoryId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? memoryToDomain(row.get()) : null;
  }

  async listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SplitSnapMemoryRecord[]> {
    const rows = await SplitSnapMemoryModel.findAll({
      where: { homeId },
      order: [['revealedAt', 'DESC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(row => memoryToDomain(row.get()));
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    const memories = await SplitSnapMemoryModel.findAll({
      where: { homeId },
      attributes: ['id'],
      transaction: unwrapTransaction(ctx),
    });
    const ids = memories.map(row => row.id);
    if (ids.length > 0) {
      await SplitSnapVaultModel.destroy({
        where: { memoryId: ids },
        transaction: unwrapTransaction(ctx),
      });
    }
    await SplitSnapMemoryModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async vaultedIds(
    userId: string,
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<Set<string>> {
    const memories = await SplitSnapMemoryModel.findAll({
      where: { homeId },
      attributes: ['id'],
      transaction: unwrapTransaction(ctx),
    });
    const ids = memories.map(row => row.id);
    if (ids.length === 0) {
      return new Set();
    }
    const saved = await SplitSnapVaultModel.findAll({
      where: { userId, memoryId: ids },
      transaction: unwrapTransaction(ctx),
    });
    return new Set(saved.map(row => row.memoryId));
  }

  async setVaulted(
    userId: string,
    memoryId: string,
    saved: boolean,
    now: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    if (!saved) {
      await SplitSnapVaultModel.destroy({
        where: { userId, memoryId },
        transaction: unwrapTransaction(ctx),
      });
      return;
    }
    const existing = await SplitSnapVaultModel.findOne({
      where: { userId, memoryId },
      transaction: unwrapTransaction(ctx),
    });
    if (!existing) {
      await SplitSnapVaultModel.create(
        { memoryId, userId, createdAt: now },
        { transaction: unwrapTransaction(ctx) },
      );
    }
  }
}
