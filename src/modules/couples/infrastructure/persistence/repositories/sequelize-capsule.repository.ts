import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  CapsuleMediaType,
  TimeCapsuleRecord,
} from '@/modules/couples/domain/capsule';
import type { CapsuleRepository } from '@/modules/couples/domain/repositories/capsule-repository';
import {
  TimeCapsuleModel,
  type TimeCapsuleRow,
} from '@/modules/couples/infrastructure/persistence/models/capsule.model';

function capsuleToDomain(row: TimeCapsuleRow): TimeCapsuleRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    authorUserId: row.authorUserId,
    title: row.title,
    body: row.body,
    mediaKey: row.mediaKey,
    mediaType: row.mediaType as CapsuleMediaType,
    unlockAt: row.unlockAt,
    openedAt: row.openedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeCapsuleRepository implements CapsuleRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insert(
    record: TimeCapsuleRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await TimeCapsuleModel.create(
      { ...record },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TimeCapsuleRecord[]> {
    const rows = await TimeCapsuleModel.findAll({
      where: { homeId },
      order: [
        ['unlockAt', 'ASC'],
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => capsuleToDomain(row.get()));
  }

  async findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<TimeCapsuleRecord | null> {
    const row = await TimeCapsuleModel.findByPk(id, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? capsuleToDomain(row.get()) : null;
  }

  async markOpened(
    id: string,
    at: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await TimeCapsuleModel.update(
      { openedAt: at, updatedAt: at },
      { where: { id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async deleteById(id: string, ctx?: PersistenceContext): Promise<void> {
    await TimeCapsuleModel.destroy({
      where: { id },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await TimeCapsuleModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
