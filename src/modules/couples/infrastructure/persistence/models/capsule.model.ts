import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface TimeCapsuleRow {
  id: string;
  homeId: string;
  authorUserId: string;
  title: string;
  body: string | null;
  mediaKey: string | null;
  mediaType: string;
  unlockAt: Date;
  openedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class TimeCapsuleModel extends Model<TimeCapsuleRow> {
  declare id: string;
  declare homeId: string;
  declare authorUserId: string;
  declare title: string;
  declare body: string | null;
  declare mediaKey: string | null;
  declare mediaType: string;
  declare unlockAt: Date;
  declare openedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initCapsuleModels(sequelize: Sequelize): void {
  TimeCapsuleModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      authorUserId: { type: DataTypes.UUID, allowNull: false, field: 'author_user_id' },
      title: { type: DataTypes.STRING(200), allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: true },
      mediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'media_key' },
      mediaType: { type: DataTypes.STRING(16), allowNull: false, field: 'media_type' },
      unlockAt: { type: DataTypes.DATE, allowNull: false, field: 'unlock_at' },
      openedAt: { type: DataTypes.DATE, allowNull: true, field: 'opened_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'time_capsules', modelName: 'TimeCapsule', underscored: true },
  );
}
