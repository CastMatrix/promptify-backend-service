import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { BatteryRecord } from '@/modules/couples/domain/battery';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
import {
  BatteryLevelModel,
  type BatteryLevelRow,
} from '@/modules/couples/infrastructure/persistence/models/battery.model';

function toDomain(row: BatteryLevelRow): BatteryRecord {
  return {
    userId: row.userId,
    homeId: row.homeId,
    level: row.level,
    isCharging: row.isCharging,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeBatteryRepository implements BatteryRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async findByUserId(userId: string, ctx?: PersistenceContext): Promise<BatteryRecord | null> {
    const row = await BatteryLevelModel.findByPk(userId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? toDomain(row.get()) : null;
  }

  async findByHomeId(homeId: string, ctx?: PersistenceContext): Promise<BatteryRecord[]> {
    const rows = await BatteryLevelModel.findAll({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => toDomain(row.get()));
  }

  async upsert(record: BatteryRecord, ctx?: PersistenceContext): Promise<void> {
    const values: BatteryLevelRow = {
      userId: record.userId,
      homeId: record.homeId,
      level: record.level,
      isCharging: record.isCharging,
      // Sequelize maintains timestamps on save; untouched on the insert path's row shape.
      createdAt: record.updatedAt,
      updatedAt: record.updatedAt,
    };
    const existing = await BatteryLevelModel.findByPk(record.userId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(values, { transaction: unwrapTransaction(ctx) });
    } else {
      await BatteryLevelModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByUserId(userId: string, ctx?: PersistenceContext): Promise<void> {
    await BatteryLevelModel.destroy({
      where: { userId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await BatteryLevelModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
