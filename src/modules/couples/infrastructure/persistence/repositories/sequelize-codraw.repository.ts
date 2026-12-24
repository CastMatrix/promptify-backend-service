import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import {
  readStoredStrokes,
  type CoDrawSessionRecord,
} from '@/modules/couples/domain/codraw';
import type { CoDrawSessionRepository } from '@/modules/couples/domain/repositories/codraw-repository';
import {
  CoDrawSessionModel,
  type CoDrawSessionRow,
} from '@/modules/couples/infrastructure/persistence/models/codraw.model';

function sessionToDomain(row: CoDrawSessionRow): CoDrawSessionRecord {
  return {
    homeId: row.homeId,
    strokes: readStoredStrokes(row.strokes),
    revision: Number.isInteger(row.revision) && row.revision >= 0 ? row.revision : 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeCoDrawSessionRepository implements CoDrawSessionRepository {
  async findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<CoDrawSessionRecord | null> {
    const row = await CoDrawSessionModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? sessionToDomain(row.get()) : null;
  }

  async upsertSession(
    record: CoDrawSessionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: CoDrawSessionRow = {
      homeId: record.homeId,
      strokes: record.strokes,
      revision: record.revision,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await CoDrawSessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await CoDrawSessionModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await CoDrawSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
