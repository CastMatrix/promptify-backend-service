import { Op, QueryTypes, UniqueConstraintError, type Sequelize, type Transaction } from 'sequelize';
import { DomainException } from '@/shared/domain/domain-exception';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  CoupleRepository,
  MemoryListQuery,
} from '@/modules/couples/domain/repositories/couple-repository';
import type {
  AnswerRecord,
  HomeRecord,
  MemoryRecord,
  MilestoneRecord,
  MoodState,
  PromptRecord,
  QuestionRecord,
} from '@/modules/couples/domain/types';
import {
  CoupleMemoryModel,
  CoupleMilestoneModel,
  DailyAnswerModel,
  DailyPromptModel,
  DailyQuestionModel,
  HomeModel,
  type HomeRow,
  type MemoryRow,
} from '@/modules/couples/infrastructure/persistence/models/couple.model';

const ACTIVE_STATUSES = ['pending', 'linked'] as const;

function mood(emoji: string | null, label: string | null, note: string | null): MoodState | null {
  if (!emoji || !label) {
    return null;
  }
  return { emoji, label, note };
}

function toHome(row: HomeRow): HomeRecord {
  return {
    id: row.id,
    status: row.status,
    inviteCode: row.inviteCode,
    creatorId: row.creatorId,
    invitedId: row.invitedId,
    linkedAt: row.linkedAt,
    creatorLastSeenAt: row.creatorLastSeenAt,
    invitedLastSeenAt: row.invitedLastSeenAt,
    together: row.together,
    kilometers: row.kilometers,
    creatorMood: mood(row.creatorMoodEmoji, row.creatorMoodLabel, row.creatorMoodNote),
    invitedMood: mood(row.invitedMoodEmoji, row.invitedMoodLabel, row.invitedMoodNote),
    meetupTitle: row.meetupTitle,
    meetupAt: row.meetupAt,
    questionStreak: row.questionStreak,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function homeColumns(home: HomeRecord): HomeRow {
  return {
    id: home.id,
    status: home.status,
    inviteCode: home.inviteCode,
    creatorId: home.creatorId,
    invitedId: home.invitedId,
    linkedAt: home.linkedAt,
    creatorLastSeenAt: home.creatorLastSeenAt,
    invitedLastSeenAt: home.invitedLastSeenAt,
    together: home.together,
    kilometers: home.kilometers,
    creatorMoodEmoji: home.creatorMood?.emoji ?? null,
    creatorMoodLabel: home.creatorMood?.label ?? null,
    creatorMoodNote: home.creatorMood?.note ?? null,
    invitedMoodEmoji: home.invitedMood?.emoji ?? null,
    invitedMoodLabel: home.invitedMood?.label ?? null,
    invitedMoodNote: home.invitedMood?.note ?? null,
    meetupTitle: home.meetupTitle,
    meetupAt: home.meetupAt,
    questionStreak: home.questionStreak,
    createdAt: home.createdAt,
    updatedAt: home.updatedAt,
  };
}

function toMemory(row: MemoryRow): MemoryRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    authorId: row.authorId,
    kind: row.kind,
    title: row.title,
    note: row.note,
    strokes: Array.isArray(row.strokes) ? row.strokes : null,
    snapId: row.snapId,
    mediaKey: row.mediaKey,
    voiceMediaKey: row.voiceMediaKey,
    voiceDurationMs: row.voiceDurationMs,
    voiceWaveform: Array.isArray(row.voiceWaveform) ? row.voiceWaveform : null,
    questionId: row.questionId,
    reactionEmoji: row.reactionEmoji,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function constraintName(error: UniqueConstraintError): string {
  const parent = error.parent as { constraint?: string } | null;
  if (parent?.constraint) {
    return parent.constraint;
  }
  return Object.keys(error.fields ?? {}).join(',');
}

function translateUnique(error: unknown): never {
  if (error instanceof UniqueConstraintError) {
    const name = constraintName(error);
    if (name.includes('invite_code')) {
      throw new DomainException('INVITE_CODE_TAKEN', 'Invite code is already in use', {
        cause: error,
      });
    }
    if (name.includes('daily_answers')) {
      throw new DomainException('ANSWER_ALREADY_EXISTS', 'You already answered this question', {
        cause: error,
      });
    }
    throw new DomainException('HOME_ALREADY_EXISTS', 'You already belong to a home', {
      cause: error,
    });
  }
  throw error;
}

function lockOf(transaction: Transaction | undefined, lock: boolean | undefined) {
  if (!lock || !transaction) {
    return undefined;
  }
  return transaction.LOCK.UPDATE;
}

export class SequelizeCoupleRepository implements CoupleRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findActiveForUser(
    userId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<HomeRecord | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await HomeModel.findOne({
      where: {
        status: { [Op.in]: [...ACTIVE_STATUSES] },
        [Op.or]: [{ creatorId: userId }, { invitedId: userId }],
      },
      transaction,
      lock: lockOf(transaction, lock),
    });
    return row ? toHome(row) : null;
  }

  async lockUser(userId: string, ctx: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    const rows = await this.sequelize.query<{ id: string }>(
      'SELECT id FROM users WHERE id = :userId AND deleted_at IS NULL FOR UPDATE',
      { replacements: { userId }, transaction, type: QueryTypes.SELECT },
    );
    if (rows.length === 0) {
      throw new DomainException('USER_NOT_FOUND', 'User not found');
    }
  }

  async insertHome(home: HomeRecord, ctx?: PersistenceContext): Promise<void> {
    try {
      await HomeModel.create(homeColumns(home), { transaction: unwrapTransaction(ctx) });
    } catch (error) {
      translateUnique(error);
    }
  }

  async saveHome(home: HomeRecord, ctx?: PersistenceContext): Promise<void> {
    const columns = homeColumns(home);
    try {
      await HomeModel.update(columns, {
        where: { id: home.id },
        transaction: unwrapTransaction(ctx),
      });
    } catch (error) {
      translateUnique(error);
    }
  }

  async findOpenByInviteCode(
    code: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<HomeRecord | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await HomeModel.findOne({
      where: { inviteCode: code, status: { [Op.in]: [...ACTIVE_STATUSES] } },
      transaction,
      lock: lockOf(transaction, lock),
    });
    return row ? toHome(row) : null;
  }

  async hasUnlinkedInviteCode(code: string, ctx?: PersistenceContext): Promise<boolean> {
    const count = await HomeModel.count({
      where: { inviteCode: code, status: 'unlinked' },
      transaction: unwrapTransaction(ctx),
    });
    return count > 0;
  }

  async findHomeById(homeId: string, ctx?: PersistenceContext): Promise<HomeRecord | null> {
    const row = await HomeModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? toHome(row) : null;
  }

  async insertMemory(memory: MemoryRecord, ctx?: PersistenceContext): Promise<void> {
    await CoupleMemoryModel.create(
      {
        id: memory.id,
        homeId: memory.homeId,
        authorId: memory.authorId,
        kind: memory.kind,
        title: memory.title,
        note: memory.note,
        strokes: memory.strokes,
        snapId: memory.snapId,
        mediaKey: memory.mediaKey,
        voiceMediaKey: memory.voiceMediaKey,
        voiceDurationMs: memory.voiceDurationMs,
        voiceWaveform: memory.voiceWaveform,
        questionId: memory.questionId,
        reactionEmoji: memory.reactionEmoji,
        createdAt: memory.createdAt,
        updatedAt: memory.updatedAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async findMemory(
    homeId: string,
    memoryId: string,
    ctx?: PersistenceContext,
  ): Promise<MemoryRecord | null> {
    const row = await CoupleMemoryModel.findOne({
      where: { id: memoryId, homeId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toMemory(row) : null;
  }

  async saveMemory(memory: MemoryRecord, ctx?: PersistenceContext): Promise<void> {
    await CoupleMemoryModel.update(
      { reactionEmoji: memory.reactionEmoji, updatedAt: memory.updatedAt },
      { where: { id: memory.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async listMemories(
    query: MemoryListQuery,
    ctx?: PersistenceContext,
  ): Promise<{ items: MemoryRecord[]; total: number }> {
    const where: { homeId: string; kind?: MemoryRecord['kind'] } = { homeId: query.homeId };
    if (query.kind) {
      where.kind = query.kind;
    }
    const result = await CoupleMemoryModel.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
      transaction: unwrapTransaction(ctx),
    });
    return { items: result.rows.map((row) => toMemory(row)), total: result.count };
  }

  async answeredQuestionIds(
    userId: string,
    questionIds: string[],
    ctx?: PersistenceContext,
  ): Promise<string[]> {
    if (questionIds.length === 0) {
      return [];
    }
    const rows = await DailyAnswerModel.findAll({
      where: { userId, questionId: { [Op.in]: questionIds } },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => row.questionId);
  }

  async listPrompts(ctx?: PersistenceContext): Promise<PromptRecord[]> {
    const rows = await DailyPromptModel.findAll({
      order: [['sortOrder', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({ id: row.id, body: row.body, sortOrder: row.sortOrder }));
  }

  async usedPromptIds(homeId: string, ctx?: PersistenceContext): Promise<number[]> {
    const rows = await DailyQuestionModel.findAll({
      attributes: ['promptId'],
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => row.promptId);
  }

  async latestQuestion(
    homeId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<QuestionRecord | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await DailyQuestionModel.findOne({
      where: { homeId },
      order: [['number', 'DESC']],
      transaction,
      lock: lockOf(transaction, lock),
    });
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      homeId: row.homeId,
      number: row.number,
      promptId: row.promptId,
      prompt: row.prompt,
      openedAt: row.openedAt,
      completedAt: row.completedAt,
    };
  }

  async insertQuestion(question: QuestionRecord, ctx?: PersistenceContext): Promise<void> {
    const now = question.openedAt;
    await DailyQuestionModel.create(
      {
        id: question.id,
        homeId: question.homeId,
        number: question.number,
        promptId: question.promptId,
        prompt: question.prompt,
        openedAt: question.openedAt,
        completedAt: question.completedAt,
        createdAt: now,
        updatedAt: now,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listAnswers(questionId: string, ctx?: PersistenceContext): Promise<AnswerRecord[]> {
    const rows = await DailyAnswerModel.findAll({
      where: { questionId },
      order: [['createdAt', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      questionId: row.questionId,
      userId: row.userId,
      body: row.body,
      createdAt: row.createdAt,
    }));
  }

  async insertAnswer(answer: AnswerRecord, ctx?: PersistenceContext): Promise<void> {
    try {
      await DailyAnswerModel.create(
        {
          id: answer.id,
          questionId: answer.questionId,
          userId: answer.userId,
          body: answer.body,
          createdAt: answer.createdAt,
          updatedAt: answer.createdAt,
        },
        { transaction: unwrapTransaction(ctx) },
      );
    } catch (error) {
      translateUnique(error);
    }
  }

  async completeQuestion(
    questionId: string,
    completedAt: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await DailyQuestionModel.update(
      { completedAt, updatedAt: completedAt },
      { where: { id: questionId }, transaction: unwrapTransaction(ctx) },
    );
  }

  async listMilestones(homeId: string, ctx?: PersistenceContext): Promise<MilestoneRecord[]> {
    const rows = await CoupleMilestoneModel.findAll({
      where: { homeId },
      order: [['createdAt', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      homeId: row.homeId,
      label: row.label,
      createdAt: row.createdAt,
    }));
  }

  async insertMilestone(milestone: MilestoneRecord, ctx?: PersistenceContext): Promise<void> {
    await CoupleMilestoneModel.create(
      {
        id: milestone.id,
        homeId: milestone.homeId,
        label: milestone.label,
        createdAt: milestone.createdAt,
        updatedAt: milestone.createdAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async deleteMemoriesByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await CoupleMemoryModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteQuestionsByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    // Answers cascade from their question at the database level.
    await DailyQuestionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteMilestonesByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await CoupleMilestoneModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
