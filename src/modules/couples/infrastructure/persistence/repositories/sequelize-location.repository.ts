import type { Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { UserLocationRecord } from '@/modules/couples/domain/location';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import {
  UserLocationModel,
  type UserLocationRow,
} from '@/modules/couples/infrastructure/persistence/models/location.model';

function toDomain(row: UserLocationRow): UserLocationRecord {
  return {
    userId: row.userId,
    homeId: row.homeId,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracyMeters: row.accuracyM,
    cityName: row.cityName,
    geocodeLatitude: row.geocodeLatitude,
    geocodeLongitude: row.geocodeLongitude,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeLocationRepository implements LocationRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async findByUserId(userId: string, ctx?: PersistenceContext): Promise<UserLocationRecord | null> {
    const row = await UserLocationModel.findByPk(userId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? toDomain(row.get()) : null;
  }

  async findByHomeId(homeId: string, ctx?: PersistenceContext): Promise<UserLocationRecord[]> {
    const rows = await UserLocationModel.findAll({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => toDomain(row.get()));
  }

  async upsert(record: UserLocationRecord, ctx?: PersistenceContext): Promise<void> {
    const values: UserLocationRow = {
      userId: record.userId,
      homeId: record.homeId,
      latitude: record.latitude,
      longitude: record.longitude,
      accuracyM: record.accuracyMeters,
      cityName: record.cityName,
      geocodeLatitude: record.geocodeLatitude,
      geocodeLongitude: record.geocodeLongitude,
      // Sequelize maintains timestamps on save; untouched on the insert path's row shape.
      createdAt: record.updatedAt,
      updatedAt: record.updatedAt,
    };
    const existing = await UserLocationModel.findByPk(record.userId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(values, { transaction: unwrapTransaction(ctx) });
    } else {
      await UserLocationModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByUserId(userId: string, ctx?: PersistenceContext): Promise<void> {
    await UserLocationModel.destroy({
      where: { userId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await UserLocationModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
