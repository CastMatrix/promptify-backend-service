import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  SplitSnapPhase,
  SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type { SplitSnapSessionRepository } from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  SplitSnapSessionModel,
  type SplitSnapSessionRow,
} from '@/modules/couples/infrastructure/persistence/models/split-snap.model';

function count(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : 0;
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
    aFrontKey: row.aFrontKey ?? null,
    aBackKey: row.aBackKey ?? null,
    aSubmittedAt: row.aSubmittedAt ?? null,
    bFrontKey: row.bFrontKey ?? null,
    bBackKey: row.bBackKey ?? null,
    bSubmittedAt: row.bSubmittedAt ?? null,
    roundsPlayed: count(row.roundsPlayed),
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
      aFrontKey: record.aFrontKey,
      aBackKey: record.aBackKey,
      aSubmittedAt: record.aSubmittedAt,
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
