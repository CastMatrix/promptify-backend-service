import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  StoredWatchPhase,
  WatchPartyStateRecord,
  WatchPlatformName,
} from '@/modules/couples/domain/watch-party';
import { WATCH_PLATFORMS } from '@/modules/couples/domain/watch-party';
import type { WatchPartyRepository } from '@/modules/couples/domain/repositories/watch-party-repository';
import {
  WatchPartyStateModel,
  type WatchPartyStateRow,
} from '@/modules/couples/infrastructure/persistence/models/watch-party.model';

function stateToDomain(row: WatchPartyStateRow): WatchPartyStateRecord {
  const platform = (WATCH_PLATFORMS as readonly string[]).includes(row.platform)
    ? (row.platform as WatchPlatformName)
    : 'Netflix';
  return {
    homeId: row.homeId,
    platform,
    title: row.title,
    aReady: row.aReady,
    bReady: row.bReady,
    phase: row.phase === 'counting' ? 'counting' : 'idle',
    startsAt: row.startsAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeWatchPartyRepository implements WatchPartyRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async findStateByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<WatchPartyStateRecord | null> {
    const row = await WatchPartyStateModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? stateToDomain(row.get()) : null;
  }

  async upsertState(
    record: WatchPartyStateRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: WatchPartyStateRow = {
      homeId: record.homeId,
      platform: record.platform,
      title: record.title,
      aReady: record.aReady,
      bReady: record.bReady,
      phase: record.phase as StoredWatchPhase,
      startsAt: record.startsAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await WatchPartyStateModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      // Keep the original creation time; only the session state moves.
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await WatchPartyStateModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await WatchPartyStateModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
