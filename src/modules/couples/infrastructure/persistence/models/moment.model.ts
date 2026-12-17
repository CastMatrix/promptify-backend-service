import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface SpecialMomentRow {
  id: string;
  homeId: string;
  authorUserId: string;
  emoji: string;
  title: string;
  note: string | null;
  occasionRef: string;
  occasionLabel: string;
  occurredAt: Date;
  mediaKey: string | null;
  mediaType: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class SpecialMomentModel extends Model<SpecialMomentRow> {
  declare id: string;
  declare homeId: string;
  declare authorUserId: string;
  declare emoji: string;
  declare title: string;
  declare note: string | null;
  declare occasionRef: string;
  declare occasionLabel: string;
  declare occurredAt: Date;
  declare mediaKey: string | null;
  declare mediaType: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface CustomOccasionRow {
  id: string;
  homeId: string;
  createdByUserId: string;
  emoji: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CustomOccasionModel extends Model<CustomOccasionRow> {
  declare id: string;
  declare homeId: string;
  declare createdByUserId: string;
  declare emoji: string;
  declare label: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initMomentModels(sequelize: Sequelize): void {
  SpecialMomentModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      authorUserId: { type: DataTypes.UUID, allowNull: false, field: 'author_user_id' },
      emoji: { type: DataTypes.STRING(32), allowNull: false },
      title: { type: DataTypes.STRING(200), allowNull: false },
      note: { type: DataTypes.TEXT, allowNull: true },
      occasionRef: { type: DataTypes.STRING(64), allowNull: false, field: 'occasion_ref' },
      occasionLabel: { type: DataTypes.STRING(160), allowNull: false, field: 'occasion_label' },
      occurredAt: { type: DataTypes.DATE, allowNull: false, field: 'occurred_at' },
      mediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'media_key' },
      mediaType: { type: DataTypes.STRING(16), allowNull: true, field: 'media_type' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'special_moments', modelName: 'SpecialMoment', underscored: true },
  );
  CustomOccasionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      createdByUserId: { type: DataTypes.UUID, allowNull: false, field: 'created_by_user_id' },
      emoji: { type: DataTypes.STRING(32), allowNull: false },
      label: { type: DataTypes.STRING(80), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'custom_occasions', modelName: 'CustomOccasion', underscored: true },
  );
}
