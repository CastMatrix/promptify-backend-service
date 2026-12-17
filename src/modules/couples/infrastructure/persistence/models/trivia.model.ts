import { DataTypes, Model, type Sequelize } from 'sequelize';
import type {
  QuestionAnswers,
  RoundQuestion,
} from '@/modules/couples/domain/trivia';

export interface TriviaQuestionRow {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  category: string;
  createdAt: Date;
  updatedAt: Date;
}

export class TriviaQuestionModel extends Model<TriviaQuestionRow> {
  declare id: string;
  declare prompt: string;
  declare options: string[];
  declare correctIndex: number;
  declare category: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface TriviaSessionRow {
  homeId: string;
  phase: string;
  currentIndex: number;
  questions: RoundQuestion[];
  answers: QuestionAnswers[];
  roundsPlayed: number;
  aTotalScore: number;
  bTotalScore: number;
  createdAt: Date;
  updatedAt: Date;
}

export class TriviaSessionModel extends Model<TriviaSessionRow> {
  declare homeId: string;
  declare phase: string;
  declare currentIndex: number;
  declare questions: RoundQuestion[];
  declare answers: QuestionAnswers[];
  declare roundsPlayed: number;
  declare aTotalScore: number;
  declare bTotalScore: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initTriviaModels(sequelize: Sequelize): void {
  TriviaQuestionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'id' },
      prompt: { type: DataTypes.STRING(300), allowNull: false },
      options: { type: DataTypes.JSONB, allowNull: false },
      correctIndex: { type: DataTypes.INTEGER, allowNull: false, field: 'correct_index' },
      category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'trivia_questions', modelName: 'TriviaQuestion', underscored: true },
  );

  TriviaSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      currentIndex: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'current_index' },
      questions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      roundsPlayed: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'rounds_played' },
      aTotalScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'a_total_score' },
      bTotalScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'b_total_score' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'trivia_sessions', modelName: 'TriviaSession', underscored: true },
  );
}
