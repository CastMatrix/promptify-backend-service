import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface TelepathyPromptRow {
  id: string;
  text: string;
  category: string;
  createdAt: Date;
  updatedAt: Date;
}

export class TelepathyPromptModel extends Model<TelepathyPromptRow> {
  declare id: string;
  declare text: string;
  declare category: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface TelepathySessionRow {
  homeId: string;
  phase: string;
  promptId: string | null;
  promptText: string | null;
  promptCategory: string;
  entryA: string | null;
  entryB: string | null;
  aNext: boolean;
  bNext: boolean;
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
  createdAt: Date;
  updatedAt: Date;
}

export class TelepathySessionModel extends Model<TelepathySessionRow> {
  declare homeId: string;
  declare phase: string;
  declare promptId: string | null;
  declare promptText: string | null;
  declare promptCategory: string;
  declare entryA: string | null;
  declare entryB: string | null;
  declare aNext: boolean;
  declare bNext: boolean;
  declare roundsPlayed: number;
  declare matches: number;
  declare currentStreak: number;
  declare bestStreak: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initTelepathyModels(sequelize: Sequelize): void {
  TelepathyPromptModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'id' },
      text: { type: DataTypes.STRING(200), allowNull: false },
      category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'telepathy_prompts', modelName: 'TelepathyPrompt', underscored: true },
  );

  TelepathySessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      promptId: { type: DataTypes.UUID, allowNull: true, field: 'prompt_id' },
      promptText: { type: DataTypes.STRING(200), allowNull: true, field: 'prompt_text' },
      promptCategory: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '', field: 'prompt_category' },
      entryA: { type: DataTypes.STRING(120), allowNull: true, field: 'entry_a' },
      entryB: { type: DataTypes.STRING(120), allowNull: true, field: 'entry_b' },
      aNext: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'a_next' },
      bNext: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'b_next' },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      matches: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      currentStreak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'current_streak' },
      bestStreak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'best_streak' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'telepathy_sessions', modelName: 'TelepathySession', underscored: true },
  );
}
