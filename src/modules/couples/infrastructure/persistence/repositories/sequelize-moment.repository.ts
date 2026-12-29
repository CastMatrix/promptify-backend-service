import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import {
  MOMENT_CATEGORIES,
  MOMENT_LOCATION_SOURCES,
  MOMENT_TEMPLATES,
  type CustomOccasionRecord,
  type MomentMediaItem,
  type MomentMediaType,
  type MomentResponsePatch,
  type MomentResponseRecord,
  type SpecialMomentRecord,
} from '@/modules/couples/domain/moment';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import {
  CustomOccasionModel,
  MomentResponseModel,
  SpecialMomentModel,
  type CustomOccasionRow,
  type SpecialMomentRow,
} from '@/modules/couples/infrastructure/persistence/models/moment.model';

function readGallery(value: unknown): MomentMediaItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is MomentMediaItem =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as MomentMediaItem).mediaKey === 'string' &&
      ((item as MomentMediaItem).mediaType === 'photo' ||
        (item as MomentMediaItem).mediaType === 'video'),
  );
}

function readStickers(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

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
    category: MOMENT_CATEGORIES.find((option) => option === row.category) ?? null,
    template: MOMENT_TEMPLATES.find((option) => option === row.template) ?? null,
    locationName: row.locationName,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    capturedAt: row.capturedAt ?? null,
    locationSource:
      MOMENT_LOCATION_SOURCES.find((option) => option === row.locationSource) ?? null,
    stickers: readStickers(row.stickers),
    gallery: readGallery(row.gallery),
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

  async listResponses(
    momentIds: string[],
    ctx?: PersistenceContext,
  ): Promise<MomentResponseRecord[]> {
    if (momentIds.length === 0) {
      return [];
    }
    const rows = await MomentResponseModel.findAll({
      where: { momentId: momentIds },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => {
      const { momentId, userId, favorite, reaction, comment } = row.get();
      return { momentId, userId, favorite, reaction, comment };
    });
  }

  async saveResponse(
    momentId: string,
    userId: string,
    patch: MomentResponsePatch,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const now = new Date();
    const transaction = unwrapTransaction(ctx);
    const defaults = {
      momentId,
      userId,
      favorite: false,
      reaction: null,
      comment: null,
      createdAt: now,
      updatedAt: now,
    };
    await MomentResponseModel.bulkCreate([defaults], {
      ignoreDuplicates: true,
      transaction,
    });
    await MomentResponseModel.update(
      { ...patch, updatedAt: now },
      { where: { momentId, userId }, transaction },
    );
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
