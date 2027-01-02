import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface TelepathyPromptRow {
  id: string;
  text: string;
  category: string;
  options: unknown;
  surprise: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class TelepathyPromptModel extends Model<TelepathyPromptRow> {
  declare id: string;
  declare text: string;
  declare category: string;
  declare options: unknown;
  declare surprise: boolean;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface TelepathySessionRow {
  homeId: string;
  phase: string;
  mode: string;
  currentIndex: number;
  questions: unknown;
  answers: unknown;
  roundsPlayed: number;
  matches: number;
  currentStreak: number;
  bestStreak: number;
  dayStreak: number;
  lastPlayedOn: string | null;
  history: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export class TelepathySessionModel extends Model<TelepathySessionRow> {
  declare homeId: string;
  declare phase: string;
  declare mode: string;
  declare currentIndex: number;
  declare questions: unknown;
  declare answers: unknown;
  declare roundsPlayed: number;
  declare matches: number;
  declare currentStreak: number;
  declare bestStreak: number;
  declare dayStreak: number;
  declare lastPlayedOn: string | null;
  declare history: unknown;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initTelepathyModels(sequelize: Sequelize): void {
  TelepathyPromptModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'id' },
      text: { type: DataTypes.STRING(200), allowNull: false },
      category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
      options: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      surprise: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'telepathy_prompts', modelName: 'TelepathyPrompt', underscored: true },
  );

  TelepathySessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      mode: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'daily' },
      currentIndex: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'current_index' },
      questions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      matches: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      currentStreak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'current_streak' },
      bestStreak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'best_streak' },
      dayStreak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'day_streak' },
      lastPlayedOn: { type: DataTypes.STRING(10), allowNull: true, field: 'last_played_on' },
      history: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'telepathy_sessions', modelName: 'TelepathySession', underscored: true },
  );
}
