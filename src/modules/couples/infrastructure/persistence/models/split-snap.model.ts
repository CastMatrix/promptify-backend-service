import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface SplitSnapSessionRow {
  homeId: string;
  phase: string;
  windowStartedAt: Date | null;
  windowEndsAt: Date | null;
  startedByUserId: string | null;
  aFrontKey: string | null;
  aBackKey: string | null;
  aSubmittedAt: Date | null;
  bFrontKey: string | null;
  bBackKey: string | null;
  bSubmittedAt: Date | null;
  roundsPlayed: number;
  createdAt: Date;
  updatedAt: Date;
}

export class SplitSnapSessionModel extends Model<SplitSnapSessionRow> {
  declare homeId: string;
  declare phase: string;
  declare windowStartedAt: Date | null;
  declare windowEndsAt: Date | null;
  declare startedByUserId: string | null;
  declare aFrontKey: string | null;
  declare aBackKey: string | null;
  declare aSubmittedAt: Date | null;
  declare bFrontKey: string | null;
  declare bBackKey: string | null;
  declare bSubmittedAt: Date | null;
  declare roundsPlayed: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initSplitSnapModels(sequelize: Sequelize): void {
  SplitSnapSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      windowStartedAt: { type: DataTypes.DATE, allowNull: true, field: 'window_started_at' },
      windowEndsAt: { type: DataTypes.DATE, allowNull: true, field: 'window_ends_at' },
      startedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'started_by_user_id' },
      aFrontKey: { type: DataTypes.STRING(512), allowNull: true, field: 'a_front_key' },
      aBackKey: { type: DataTypes.STRING(512), allowNull: true, field: 'a_back_key' },
      aSubmittedAt: { type: DataTypes.DATE, allowNull: true, field: 'a_submitted_at' },
      bFrontKey: { type: DataTypes.STRING(512), allowNull: true, field: 'b_front_key' },
      bBackKey: { type: DataTypes.STRING(512), allowNull: true, field: 'b_back_key' },
      bSubmittedAt: { type: DataTypes.DATE, allowNull: true, field: 'b_submitted_at' },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'split_snap_sessions', modelName: 'SplitSnapSession', underscored: true },
  );
}
