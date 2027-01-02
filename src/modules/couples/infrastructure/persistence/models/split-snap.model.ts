import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface SplitSnapSessionRow {
  homeId: string;
  phase: string;
  windowStartedAt: Date | null;
  windowEndsAt: Date | null;
  startedByUserId: string | null;
  themeId: string | null;
  themeLabel: string | null;
  challengeDate: string | null;
  aMediaKey: string | null;
  aCamera: string | null;
  aFrontKey: string | null;
  aBackKey: string | null;
  aSubmittedAt: Date | null;
  bMediaKey: string | null;
  bCamera: string | null;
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
  declare themeId: string | null;
  declare themeLabel: string | null;
  declare challengeDate: string | null;
  declare aMediaKey: string | null;
  declare aCamera: string | null;
  declare aFrontKey: string | null;
  declare aBackKey: string | null;
  declare aSubmittedAt: Date | null;
  declare bMediaKey: string | null;
  declare bCamera: string | null;
  declare bFrontKey: string | null;
  declare bBackKey: string | null;
  declare bSubmittedAt: Date | null;
  declare roundsPlayed: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface SplitSnapMemoryRow {
  id: string;
  homeId: string;
  themeId: string;
  themeLabel: string | null;
  challengeDate: string;
  aMediaKey: string;
  aCamera: string;
  bMediaKey: string;
  bCamera: string;
  revealedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class SplitSnapMemoryModel extends Model<SplitSnapMemoryRow> {
  declare id: string;
  declare homeId: string;
  declare themeId: string;
  declare themeLabel: string | null;
  declare challengeDate: string;
  declare aMediaKey: string;
  declare aCamera: string;
  declare bMediaKey: string;
  declare bCamera: string;
  declare revealedAt: Date;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface SplitSnapVaultRow {
  memoryId: string;
  userId: string;
  createdAt: Date;
}

export class SplitSnapVaultModel extends Model<SplitSnapVaultRow> {
  declare memoryId: string;
  declare userId: string;
  declare createdAt: Date;
}

export function initSplitSnapModels(sequelize: Sequelize): void {
  SplitSnapSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      windowStartedAt: { type: DataTypes.DATE, allowNull: true, field: 'window_started_at' },
      windowEndsAt: { type: DataTypes.DATE, allowNull: true, field: 'window_ends_at' },
      startedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'started_by_user_id' },
      themeId: { type: DataTypes.STRING(32), allowNull: true, field: 'theme_id' },
      themeLabel: { type: DataTypes.STRING(120), allowNull: true, field: 'theme_label' },
      challengeDate: { type: DataTypes.DATEONLY, allowNull: true, field: 'challenge_date' },
      aMediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'a_media_key' },
      aCamera: { type: DataTypes.STRING(8), allowNull: true, field: 'a_camera' },
      aFrontKey: { type: DataTypes.STRING(512), allowNull: true, field: 'a_front_key' },
      aBackKey: { type: DataTypes.STRING(512), allowNull: true, field: 'a_back_key' },
      aSubmittedAt: { type: DataTypes.DATE, allowNull: true, field: 'a_submitted_at' },
      bMediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'b_media_key' },
      bCamera: { type: DataTypes.STRING(8), allowNull: true, field: 'b_camera' },
      bFrontKey: { type: DataTypes.STRING(512), allowNull: true, field: 'b_front_key' },
      bBackKey: { type: DataTypes.STRING(512), allowNull: true, field: 'b_back_key' },
      bSubmittedAt: { type: DataTypes.DATE, allowNull: true, field: 'b_submitted_at' },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'split_snap_sessions', modelName: 'SplitSnapSession', underscored: true },
  );

  SplitSnapMemoryModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      themeId: { type: DataTypes.STRING(32), allowNull: false, field: 'theme_id' },
      themeLabel: { type: DataTypes.STRING(120), allowNull: true, field: 'theme_label' },
      challengeDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'challenge_date' },
      aMediaKey: { type: DataTypes.STRING(512), allowNull: false, field: 'a_media_key' },
      aCamera: { type: DataTypes.STRING(8), allowNull: false, field: 'a_camera' },
      bMediaKey: { type: DataTypes.STRING(512), allowNull: false, field: 'b_media_key' },
      bCamera: { type: DataTypes.STRING(8), allowNull: false, field: 'b_camera' },
      revealedAt: { type: DataTypes.DATE, allowNull: false, field: 'revealed_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'split_snap_memories', modelName: 'SplitSnapMemory', underscored: true },
  );

  SplitSnapVaultModel.init(
    {
      memoryId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'memory_id' },
      userId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'user_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'split_snap_vault',
      modelName: 'SplitSnapVault',
      underscored: true,
      updatedAt: false,
    },
  );
}
