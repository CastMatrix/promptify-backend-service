import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  CustomOccasionRecord,
  MomentMediaType,
  SpecialMomentRecord,
} from '@/modules/couples/domain/moment';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import {
  CustomOccasionModel,
  SpecialMomentModel,
  type CustomOccasionRow,
  type SpecialMomentRow,
} from '@/modules/couples/infrastructure/persistence/models/moment.model';

function momentToDomain(row: SpecialMomentRow): SpecialMomentRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    authorUserId: row.authorUserId,
    emoji: row.emoji,
    title: row.title,
    note: row.note,
    occasionRef: row.occasionRef,
    occasionLabel: row.occasionLabel,
    occurredAt: row.occurredAt,
    mediaKey: row.mediaKey,
    mediaType:
      row.mediaType === 'photo' || row.mediaType === 'video'
        ? (row.mediaType as MomentMediaType)
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function occasionToDomain(row: CustomOccasionRow): CustomOccasionRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    createdByUserId: row.createdByUserId,
    emoji: row.emoji,
    label: row.label,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeMomentRepository implements MomentRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insert(
    record: SpecialMomentRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await SpecialMomentModel.create(
      { ...record },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SpecialMomentRecord[]> {
    const rows = await SpecialMomentModel.findAll({
      where: { homeId },
      order: [
        ['occurredAt', 'DESC'],
        ['createdAt', 'DESC'],
        ['id', 'ASC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => momentToDomain(row.get()));
  }

  async findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<SpecialMomentRecord | null> {
    const row = await SpecialMomentModel.findByPk(id, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? momentToDomain(row.get()) : null;
  }

  async deleteById(id: string, ctx?: PersistenceContext): Promise<void> {
    await SpecialMomentModel.destroy({
      where: { id },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await SpecialMomentModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}

export class SequelizeCustomOccasionRepository
  implements CustomOccasionRepository
{
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insert(
    record: CustomOccasionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await CustomOccasionModel.create(
      { ...record },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<CustomOccasionRecord[]> {
    const rows = await CustomOccasionModel.findAll({
      where: { homeId },
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => occasionToDomain(row.get()));
  }

  async findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<CustomOccasionRecord | null> {
    const row = await CustomOccasionModel.findByPk(id, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? occasionToDomain(row.get()) : null;
  }

  async deleteById(id: string, ctx?: PersistenceContext): Promise<void> {
    await CustomOccasionModel.destroy({
      where: { id },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await CustomOccasionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
