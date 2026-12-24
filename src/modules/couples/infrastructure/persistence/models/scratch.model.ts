import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface ScratchSurpriseRow {
  id: string;
  text: string;
  category: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ScratchSurpriseModel extends Model<ScratchSurpriseRow> {
  declare id: string;
  declare text: string;
  declare category: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface ScratchSessionRow {
  homeId: string;
  phase: string;
  surpriseId: string | null;
  surpriseText: string | null;
  surpriseCategory: string;
  foilTheme: string;
  scratchPercent: number;
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  roundsPlayed: number;
  createdAt: Date;
  updatedAt: Date;
}

export class ScratchSessionModel extends Model<ScratchSessionRow> {
  declare homeId: string;
  declare phase: string;
  declare surpriseId: string | null;
  declare surpriseText: string | null;
  declare surpriseCategory: string;
  declare foilTheme: string;
  declare scratchPercent: number;
  declare dealtByUserId: string | null;
  declare revealedByUserId: string | null;
  declare roundsPlayed: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initScratchModels(sequelize: Sequelize): void {
  ScratchSurpriseModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'id' },
      text: { type: DataTypes.STRING(240), allowNull: false },
      category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'scratch_surprises', modelName: 'ScratchSurprise', underscored: true },
  );

  ScratchSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      surpriseId: { type: DataTypes.UUID, allowNull: true, field: 'surprise_id' },
      surpriseText: { type: DataTypes.STRING(240), allowNull: true, field: 'surprise_text' },
      surpriseCategory: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '', field: 'surprise_category' },
      foilTheme: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'gold', field: 'foil_theme' },
      scratchPercent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'scratch_percent' },
      dealtByUserId: { type: DataTypes.UUID, allowNull: true, field: 'dealt_by_user_id' },
      revealedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'revealed_by_user_id' },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'scratch_sessions', modelName: 'ScratchSession', underscored: true },
  );
}
