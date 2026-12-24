import { Op, type Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { MemoryMapRepository } from '@/modules/couples/domain/repositories/memory-map-repository';
import type {
  MapJourneyRecord,
  MapJourneyStopRecord,
  MapLocationSource,
  MapMediaType,
  MapMemoryMediaRecord,
  MapMemoryPrefsRecord,
  MapMemoryRecord,
  MapVisibility,
} from '@/modules/couples/domain/memory-map';
import {
  MapJourneyModel,
  MapJourneyStopModel,
  MapMemoryMediaModel,
  MapMemoryModel,
  MapMemoryPrefsModel,
} from '@/modules/couples/infrastructure/persistence/models/memory-map.model';

function dateOnly(value: string | Date): string {
  return String(value).slice(0, 10);
}

function memoryToDomain(row: MapMemoryModel): MapMemoryRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    createdBy: row.createdBy,
    title: row.title,
    description: row.description,
    visibility: row.visibility as MapVisibility,
    memoryDate: dateOnly(row.memoryDate),
    capturedAt: row.capturedAt,
    latitude: row.latitude,
    longitude: row.longitude,
    altitude: row.altitude,
    placeName: row.placeName,
    formattedAddress: row.formattedAddress,
    city: row.city,
    region: row.region,
    country: row.country,
    locationSource: (row.locationSource as MapLocationSource | null) ?? null,
    collection: row.collection,
    vaultMemoryId: row.vaultMemoryId,
    voiceMediaKey: row.voiceMediaKey,
    voiceDurationMs: row.voiceDurationMs,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mediaToDomain(row: MapMemoryMediaModel): MapMemoryMediaRecord {
  return {
    id: row.id,
    memoryId: row.memoryId,
    mediaKey: row.mediaKey,
    mediaType: row.mediaType as MapMediaType,
    capturedAt: row.capturedAt,
    latitude: row.latitude,
    longitude: row.longitude,
    metadataAvailable: row.metadataAvailable,
    displayOrder: row.displayOrder,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
  };
}

function journeyToDomain(row: MapJourneyModel): MapJourneyRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    createdBy: row.createdBy,
    title: row.title,
    description: row.description,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeMemoryMapRepository implements MemoryMapRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insertMemory(record: MapMemoryRecord, ctx?: PersistenceContext): Promise<void> {
    await MapMemoryModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async saveMemory(record: MapMemoryRecord, ctx?: PersistenceContext): Promise<void> {
    await MapMemoryModel.update(
      { ...record },
      { where: { id: record.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async findMemory(id: string, ctx?: PersistenceContext): Promise<MapMemoryRecord | null> {
    const row = await MapMemoryModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row ? memoryToDomain(row) : null;
  }

  async listMemories(homeId: string, ctx?: PersistenceContext): Promise<MapMemoryRecord[]> {
    const rows = await MapMemoryModel.findAll({
      where: { homeId, deletedAt: null },
      order: [
        ['memoryDate', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(memoryToDomain);
  }

  async insertMedia(record: MapMemoryMediaRecord, ctx?: PersistenceContext): Promise<void> {
    await MapMemoryMediaModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async listMedia(memoryIds: string[], ctx?: PersistenceContext): Promise<MapMemoryMediaRecord[]> {
    if (memoryIds.length === 0) {
      return [];
    }
    const rows = await MapMemoryMediaModel.findAll({
      where: { memoryId: { [Op.in]: memoryIds } },
      order: [['displayOrder', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(mediaToDomain);
  }

  async deleteMedia(memoryId: string, ctx?: PersistenceContext): Promise<void> {
    await MapMemoryMediaModel.destroy({
      where: { memoryId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async insertJourney(record: MapJourneyRecord, ctx?: PersistenceContext): Promise<void> {
    await MapJourneyModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async saveJourney(record: MapJourneyRecord, ctx?: PersistenceContext): Promise<void> {
    await MapJourneyModel.update(
      { ...record },
      { where: { id: record.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async findJourney(id: string, ctx?: PersistenceContext): Promise<MapJourneyRecord | null> {
    const row = await MapJourneyModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row ? journeyToDomain(row) : null;
  }

  async listJourneys(homeId: string, ctx?: PersistenceContext): Promise<MapJourneyRecord[]> {
    const rows = await MapJourneyModel.findAll({
      where: { homeId },
      order: [['createdAt', 'DESC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(journeyToDomain);
  }

  async deleteJourney(id: string, ctx?: PersistenceContext): Promise<void> {
    await MapJourneyStopModel.destroy({
      where: { journeyId: id },
      transaction: unwrapTransaction(ctx),
    });
    await MapJourneyModel.destroy({
      where: { id },
      transaction: unwrapTransaction(ctx),
    });
  }

  async replaceStops(
    journeyId: string,
    stops: MapJourneyStopRecord[],
    ctx?: PersistenceContext,
  ): Promise<void> {
    await MapJourneyStopModel.destroy({
      where: { journeyId },
      transaction: unwrapTransaction(ctx),
    });
    if (stops.length === 0) {
      return;
    }
    await MapJourneyStopModel.bulkCreate(
      stops.map((stop) => ({ ...stop })),
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listStops(
    journeyIds: string[],
    ctx?: PersistenceContext,
  ): Promise<MapJourneyStopRecord[]> {
    if (journeyIds.length === 0) {
      return [];
    }
    const rows = await MapJourneyStopModel.findAll({
      where: { journeyId: { [Op.in]: journeyIds } },
      order: [['displayOrder', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      journeyId: row.journeyId,
      memoryId: row.memoryId,
      displayOrder: row.displayOrder,
    }));
  }

  async findPrefs(
    userId: string,
    ctx?: PersistenceContext,
  ): Promise<MapMemoryPrefsRecord | null> {
    const row = await MapMemoryPrefsModel.findByPk(userId, {
      transaction: unwrapTransaction(ctx),
    });
    return row
      ? { userId: row.userId, nearbyReminders: row.nearbyReminders, updatedAt: row.updatedAt }
      : null;
  }

  async savePrefs(record: MapMemoryPrefsRecord, ctx?: PersistenceContext): Promise<void> {
    await MapMemoryPrefsModel.upsert(
      { ...record },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    const memories = await MapMemoryModel.findAll({
      where: { homeId },
      attributes: ['id'],
      transaction,
    });
    const journeys = await MapJourneyModel.findAll({
      where: { homeId },
      attributes: ['id'],
      transaction,
    });
    const memoryIds = memories.map((row) => row.id);
    const journeyIds = journeys.map((row) => row.id);
    if (journeyIds.length > 0) {
      await MapJourneyStopModel.destroy({
        where: { journeyId: { [Op.in]: journeyIds } },
        transaction,
      });
    }
    if (memoryIds.length > 0) {
      await MapMemoryMediaModel.destroy({
        where: { memoryId: { [Op.in]: memoryIds } },
        transaction,
      });
    }
    await MapJourneyModel.destroy({ where: { homeId }, transaction });
    await MapMemoryModel.destroy({ where: { homeId }, transaction });
  }
}
