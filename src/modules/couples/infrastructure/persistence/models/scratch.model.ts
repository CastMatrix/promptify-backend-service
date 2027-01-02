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
  creatorScratchPercent: number;
  invitedScratchPercent: number;
  scratchMask: number[];
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  roundsPlayed: number;
  cardType: string;
  recipientUserId: string | null;
  occasion: string | null;
  dailyKey: string | null;
  lastDailyKey: string | null;
  timezone: string | null;
  creatorBirthday: string | null;
  invitedBirthday: string | null;
  resetRequestedByUserId: string | null;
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
  declare creatorScratchPercent: number;
  declare invitedScratchPercent: number;
  declare scratchMask: number[];
  declare dealtByUserId: string | null;
  declare revealedByUserId: string | null;
  declare roundsPlayed: number;
  declare cardType: string;
  declare recipientUserId: string | null;
  declare occasion: string | null;
  declare dailyKey: string | null;
  declare lastDailyKey: string | null;
  declare timezone: string | null;
  declare creatorBirthday: string | null;
  declare invitedBirthday: string | null;
  declare resetRequestedByUserId: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface ScratchRevealRow {
  id: string;
  homeId: string;
  surpriseText: string;
  surpriseCategory: string;
  cardType: string;
  occasion: string | null;
  foilTheme: string;
  dealtByUserId: string | null;
  revealedByUserId: string | null;
  creatorScratchPercent: number;
  invitedScratchPercent: number;
  revealedAt: Date;
  createdAt: Date;
}

export class ScratchRevealModel extends Model<ScratchRevealRow> {
  declare id: string;
  declare homeId: string;
  declare surpriseText: string;
  declare surpriseCategory: string;
  declare cardType: string;
  declare occasion: string | null;
  declare foilTheme: string;
  declare dealtByUserId: string | null;
  declare revealedByUserId: string | null;
  declare creatorScratchPercent: number;
  declare invitedScratchPercent: number;
  declare revealedAt: Date;
  declare createdAt: Date;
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
      surpriseCategory: {
        type: DataTypes.STRING(48),
        allowNull: false,
        defaultValue: '',
        field: 'surprise_category',
      },
      foilTheme: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'gold',
        field: 'foil_theme',
      },
      scratchPercent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'scratch_percent',
      },
      creatorScratchPercent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'creator_scratch_percent',
      },
      invitedScratchPercent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'invited_scratch_percent',
      },
      scratchMask: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
        field: 'scratch_mask',
      },
      dealtByUserId: { type: DataTypes.UUID, allowNull: true, field: 'dealt_by_user_id' },
      revealedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'revealed_by_user_id' },
      roundsPlayed: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'rounds_played',
      },
      cardType: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'shared_random',
        field: 'card_type',
      },
      recipientUserId: { type: DataTypes.UUID, allowNull: true, field: 'recipient_user_id' },
      occasion: { type: DataTypes.STRING(24), allowNull: true },
      dailyKey: { type: DataTypes.STRING(10), allowNull: true, field: 'daily_key' },
      lastDailyKey: { type: DataTypes.STRING(10), allowNull: true, field: 'last_daily_key' },
      timezone: { type: DataTypes.STRING(64), allowNull: true },
      creatorBirthday: { type: DataTypes.STRING(5), allowNull: true, field: 'creator_birthday' },
      invitedBirthday: { type: DataTypes.STRING(5), allowNull: true, field: 'invited_birthday' },
      resetRequestedByUserId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'reset_requested_by_user_id',
      },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'scratch_sessions', modelName: 'ScratchSession', underscored: true },
  );

  ScratchRevealModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      surpriseText: { type: DataTypes.STRING(240), allowNull: false, field: 'surprise_text' },
      surpriseCategory: {
        type: DataTypes.STRING(48),
        allowNull: false,
        defaultValue: '',
        field: 'surprise_category',
      },
      cardType: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'shared_random',
        field: 'card_type',
      },
      occasion: { type: DataTypes.STRING(24), allowNull: true },
      foilTheme: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'gold',
        field: 'foil_theme',
      },
      dealtByUserId: { type: DataTypes.UUID, allowNull: true, field: 'dealt_by_user_id' },
      revealedByUserId: { type: DataTypes.UUID, allowNull: true, field: 'revealed_by_user_id' },
      creatorScratchPercent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'creator_scratch_percent',
      },
      invitedScratchPercent: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'invited_scratch_percent',
      },
      revealedAt: { type: DataTypes.DATE, allowNull: false, field: 'revealed_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'scratch_reveals',
      modelName: 'ScratchReveal',
      underscored: true,
      updatedAt: false,
    },
  );
}
