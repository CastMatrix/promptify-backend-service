import { DataTypes, Model, type Sequelize } from 'sequelize';
import type { DoodleStroke, HomeStatus, MemoryKind } from '@/modules/couples/domain/types';

export interface HomeRow {
  id: string;
  status: HomeStatus;
  inviteCode: string;
  creatorId: string;
  invitedId: string | null;
  linkedAt: Date | null;
  creatorLastSeenAt: Date | null;
  invitedLastSeenAt: Date | null;
  together: boolean;
  kilometers: number;
  creatorMoodEmoji: string | null;
  creatorMoodLabel: string | null;
  creatorMoodNote: string | null;
  invitedMoodEmoji: string | null;
  invitedMoodLabel: string | null;
  invitedMoodNote: string | null;
  meetupTitle: string | null;
  meetupAt: Date | null;
  questionStreak: number;
  createdAt: Date;
  updatedAt: Date;
}

export class HomeModel extends Model<HomeRow, HomeRow> implements HomeRow {
  declare id: string;
  declare status: HomeStatus;
  declare inviteCode: string;
  declare creatorId: string;
  declare invitedId: string | null;
  declare linkedAt: Date | null;
  declare creatorLastSeenAt: Date | null;
  declare invitedLastSeenAt: Date | null;
  declare together: boolean;
  declare kilometers: number;
  declare creatorMoodEmoji: string | null;
  declare creatorMoodLabel: string | null;
  declare creatorMoodNote: string | null;
  declare invitedMoodEmoji: string | null;
  declare invitedMoodLabel: string | null;
  declare invitedMoodNote: string | null;
  declare meetupTitle: string | null;
  declare meetupAt: Date | null;
  declare questionStreak: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface MemoryRow {
  id: string;
  homeId: string;
  authorId: string;
  kind: MemoryKind;
  title: string;
  note: string | null;
  strokes: DoodleStroke[] | null;
  snapId: string | null;
  mediaKey: string | null;
  voiceMediaKey: string | null;
  voiceDurationMs: number | null;
  voiceWaveform: number[] | null;
  questionId: string | null;
  reactionEmoji: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class CoupleMemoryModel extends Model<MemoryRow, MemoryRow> implements MemoryRow {
  declare id: string;
  declare homeId: string;
  declare authorId: string;
  declare kind: MemoryKind;
  declare title: string;
  declare note: string | null;
  declare strokes: DoodleStroke[] | null;
  declare snapId: string | null;
  declare mediaKey: string | null;
  declare voiceMediaKey: string | null;
  declare voiceDurationMs: number | null;
  declare voiceWaveform: number[] | null;
  declare questionId: string | null;
  declare reactionEmoji: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface PromptRow {
  id: number;
  body: string;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export class DailyPromptModel extends Model<PromptRow, PromptRow> implements PromptRow {
  declare id: number;
  declare body: string;
  declare sortOrder: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface QuestionRow {
  id: string;
  homeId: string;
  number: number;
  promptId: number;
  prompt: string;
  openedAt: Date;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class DailyQuestionModel extends Model<QuestionRow, QuestionRow> implements QuestionRow {
  declare id: string;
  declare homeId: string;
  declare number: number;
  declare promptId: number;
  declare prompt: string;
  declare openedAt: Date;
  declare completedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface AnswerRow {
  id: string;
  questionId: string;
  userId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export class DailyAnswerModel extends Model<AnswerRow, AnswerRow> implements AnswerRow {
  declare id: string;
  declare questionId: string;
  declare userId: string;
  declare body: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface MilestoneRow {
  id: string;
  homeId: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
}

export class CoupleMilestoneModel
  extends Model<MilestoneRow, MilestoneRow>
  implements MilestoneRow
{
  declare id: string;
  declare homeId: string;
  declare label: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initCoupleModels(sequelize: Sequelize): void {
  HomeModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      status: { type: DataTypes.STRING(20), allowNull: false },
      inviteCode: { type: DataTypes.STRING(7), allowNull: false },
      creatorId: { type: DataTypes.UUID, allowNull: false },
      invitedId: { type: DataTypes.UUID, allowNull: true },
      linkedAt: { type: DataTypes.DATE, allowNull: true },
      creatorLastSeenAt: { type: DataTypes.DATE, allowNull: true },
      invitedLastSeenAt: { type: DataTypes.DATE, allowNull: true },
      together: { type: DataTypes.BOOLEAN, allowNull: false },
      kilometers: { type: DataTypes.INTEGER, allowNull: false },
      creatorMoodEmoji: { type: DataTypes.STRING(16), allowNull: true },
      creatorMoodLabel: { type: DataTypes.STRING(20), allowNull: true },
      creatorMoodNote: { type: DataTypes.STRING(40), allowNull: true },
      invitedMoodEmoji: { type: DataTypes.STRING(16), allowNull: true },
      invitedMoodLabel: { type: DataTypes.STRING(20), allowNull: true },
      invitedMoodNote: { type: DataTypes.STRING(40), allowNull: true },
      meetupTitle: { type: DataTypes.STRING(80), allowNull: true },
      meetupAt: { type: DataTypes.DATE, allowNull: true },
      questionStreak: { type: DataTypes.INTEGER, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'homes', modelName: 'Home', underscored: true },
  );

  DailyPromptModel.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: false },
      sortOrder: { type: DataTypes.INTEGER, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'daily_prompts', modelName: 'DailyPrompt', underscored: true },
  );

  DailyQuestionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false },
      number: { type: DataTypes.INTEGER, allowNull: false },
      promptId: { type: DataTypes.INTEGER, allowNull: false },
      prompt: { type: DataTypes.TEXT, allowNull: false },
      openedAt: { type: DataTypes.DATE, allowNull: false },
      completedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'daily_questions', modelName: 'DailyQuestion', underscored: true },
  );

  DailyAnswerModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      questionId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'daily_answers', modelName: 'DailyAnswer', underscored: true },
  );

  CoupleMemoryModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false },
      authorId: { type: DataTypes.UUID, allowNull: false },
      kind: { type: DataTypes.STRING(20), allowNull: false },
      title: { type: DataTypes.STRING(200), allowNull: false },
      note: { type: DataTypes.STRING(500), allowNull: true },
      strokes: { type: DataTypes.JSONB, allowNull: true },
      snapId: { type: DataTypes.STRING(20), allowNull: true },
      mediaKey: { type: DataTypes.STRING(300), allowNull: true },
      voiceMediaKey: { type: DataTypes.STRING(300), allowNull: true },
      voiceDurationMs: { type: DataTypes.INTEGER, allowNull: true },
      voiceWaveform: { type: DataTypes.JSONB, allowNull: true },
      questionId: { type: DataTypes.UUID, allowNull: true },
      reactionEmoji: { type: DataTypes.STRING(16), allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'couple_memories', modelName: 'CoupleMemory', underscored: true },
  );

  CoupleMilestoneModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false },
      label: { type: DataTypes.STRING(60), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'couple_milestones',
      modelName: 'CoupleMilestone',
      underscored: true,
    },
  );
}
