import { DataTypes, Model, type Sequelize } from 'sequelize';
import type { PushPlatform } from '@/modules/notifications/domain/push-device';

export interface PushDeviceRow {
  id: string;
  userId: string;
  token: string;
  platform: PushPlatform;
  createdAt: Date;
  updatedAt: Date;
}

export class PushDeviceModel extends Model<PushDeviceRow, PushDeviceRow> implements PushDeviceRow {
  declare id: string;
  declare userId: string;
  declare token: string;
  declare platform: PushPlatform;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initNotificationModels(sequelize: Sequelize): void {
  PushDeviceModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      token: { type: DataTypes.STRING(512), allowNull: false },
      platform: { type: DataTypes.STRING(10), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'push_devices', modelName: 'PushDevice', underscored: true },
  );
}
