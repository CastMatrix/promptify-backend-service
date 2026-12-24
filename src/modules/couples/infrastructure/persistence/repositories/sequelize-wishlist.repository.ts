import { Op, type Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { WishlistRepository } from '@/modules/couples/domain/repositories/wishlist-repository';
import type {
  MatchStatus,
  SurpriseStatus,
  WishCategory,
  WishCommentRecord,
  WishHistoryRecord,
  WishMatchRecord,
  WishMediaRecord,
  WishOwnership,
  WishPriority,
  WishReaction,
  WishReactionRecord,
  WishRecord,
  WishStatus,
  WishSurpriseRecord,
  WishVisibility,
} from '@/modules/couples/domain/wishlist';
import {
  WishCommentModel,
  WishHistoryModel,
  WishMatchModel,
  WishMediaModel,
  WishModel,
  WishReactionModel,
  WishSurpriseModel,
} from '@/modules/couples/infrastructure/persistence/models/wishlist.model';

function wishToDomain(row: WishModel): WishRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    createdBy: row.createdBy,
    title: row.title,
    description: row.description,
    category: row.category as WishCategory,
    ownership: row.ownership as WishOwnership,
    visibility: row.visibility as WishVisibility,
    priority: row.priority as WishPriority,
    status: row.status as WishStatus,
    targetDate: row.targetDate,
    estimatedBudget: row.estimatedBudget,
    currency: row.currency,
    location: row.location,
    personalNote: row.personalNote,
    coverKey: row.coverKey,
    plannedAt: row.plannedAt,
    memoryId: row.memoryId,
    completedAt: row.completedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeWishlistRepository implements WishlistRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insertWish(record: WishRecord, ctx?: PersistenceContext): Promise<void> {
    await WishModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async saveWish(record: WishRecord, ctx?: PersistenceContext): Promise<void> {
    await WishModel.update(
      { ...record },
      { where: { id: record.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async findWish(id: string, ctx?: PersistenceContext): Promise<WishRecord | null> {
    const row = await WishModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row ? wishToDomain(row) : null;
  }

  async listWishes(homeId: string, ctx?: PersistenceContext): Promise<WishRecord[]> {
    const rows = await WishModel.findAll({
      where: { homeId, deletedAt: null },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(wishToDomain);
  }

  async insertMedia(record: WishMediaRecord, ctx?: PersistenceContext): Promise<void> {
    await WishMediaModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async listMedia(wishIds: string[], ctx?: PersistenceContext): Promise<WishMediaRecord[]> {
    if (wishIds.length === 0) {
      return [];
    }
    const rows = await WishMediaModel.findAll({
      where: { wishId: { [Op.in]: wishIds } },
      order: [['createdAt', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      wishId: row.wishId,
      mediaKey: row.mediaKey,
      uploadedBy: row.uploadedBy,
      createdAt: row.createdAt,
    }));
  }

  async deleteMedia(wishId: string, ctx?: PersistenceContext): Promise<void> {
    await WishMediaModel.destroy({
      where: { wishId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async upsertReaction(record: WishReactionRecord, ctx?: PersistenceContext): Promise<void> {
    const existing = await WishReactionModel.findOne({
      where: { wishId: record.wishId, userId: record.userId },
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(
        { reaction: record.reaction },
        { transaction: unwrapTransaction(ctx) },
      );
      return;
    }
    await WishReactionModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async deleteReaction(
    wishId: string,
    userId: string,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await WishReactionModel.destroy({
      where: { wishId, userId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async listReactions(
    wishIds: string[],
    ctx?: PersistenceContext,
  ): Promise<WishReactionRecord[]> {
    if (wishIds.length === 0) {
      return [];
    }
    const rows = await WishReactionModel.findAll({
      where: { wishId: { [Op.in]: wishIds } },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      wishId: row.wishId,
      userId: row.userId,
      reaction: row.reaction as WishReaction,
      createdAt: row.createdAt,
    }));
  }

  async insertComment(record: WishCommentRecord, ctx?: PersistenceContext): Promise<void> {
    await WishCommentModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async findComment(id: string, ctx?: PersistenceContext): Promise<WishCommentRecord | null> {
    const row = await WishCommentModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row
      ? {
          id: row.id,
          wishId: row.wishId,
          userId: row.userId,
          body: row.body,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        }
      : null;
  }

  async deleteComment(id: string, ctx?: PersistenceContext): Promise<void> {
    await WishCommentModel.destroy({ where: { id }, transaction: unwrapTransaction(ctx) });
  }

  async listComments(wishId: string, ctx?: PersistenceContext): Promise<WishCommentRecord[]> {
    const rows = await WishCommentModel.findAll({
      where: { wishId },
      order: [['createdAt', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      wishId: row.wishId,
      userId: row.userId,
      body: row.body,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  async insertHistory(record: WishHistoryRecord, ctx?: PersistenceContext): Promise<void> {
    await WishHistoryModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async listHistory(wishId: string, ctx?: PersistenceContext): Promise<WishHistoryRecord[]> {
    const rows = await WishHistoryModel.findAll({
      where: { wishId },
      order: [['createdAt', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({
      id: row.id,
      wishId: row.wishId,
      changedBy: row.changedBy,
      previousStatus: (row.previousStatus as WishHistoryRecord['previousStatus']) ?? null,
      newStatus: row.newStatus as WishHistoryRecord['newStatus'],
      createdAt: row.createdAt,
    }));
  }

  async insertMatch(record: WishMatchRecord, ctx?: PersistenceContext): Promise<void> {
    await WishMatchModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async saveMatch(record: WishMatchRecord, ctx?: PersistenceContext): Promise<void> {
    await WishMatchModel.update(
      { status: record.status, similarity: record.similarity, updatedAt: record.updatedAt },
      { where: { id: record.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async findMatch(id: string, ctx?: PersistenceContext): Promise<WishMatchRecord | null> {
    const row = await WishMatchModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row ? matchToDomain(row) : null;
  }

  async findMatchPair(
    firstWishId: string,
    secondWishId: string,
    ctx?: PersistenceContext,
  ): Promise<WishMatchRecord | null> {
    const row = await WishMatchModel.findOne({
      where: { firstWishId, secondWishId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? matchToDomain(row) : null;
  }

  async listMatches(homeId: string, ctx?: PersistenceContext): Promise<WishMatchRecord[]> {
    const rows = await WishMatchModel.findAll({
      where: { homeId },
      order: [['createdAt', 'DESC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(matchToDomain);
  }

  async saveSurprise(record: WishSurpriseRecord, ctx?: PersistenceContext): Promise<void> {
    const existing = await WishSurpriseModel.findByPk(record.wishId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      await existing.update(
        { status: record.status, updatedAt: record.updatedAt },
        { transaction: unwrapTransaction(ctx) },
      );
      return;
    }
    await WishSurpriseModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async findSurprise(
    wishId: string,
    ctx?: PersistenceContext,
  ): Promise<WishSurpriseRecord | null> {
    const row = await WishSurpriseModel.findByPk(wishId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? surpriseToDomain(row) : null;
  }

  async deleteSurprise(wishId: string, ctx?: PersistenceContext): Promise<void> {
    await WishSurpriseModel.destroy({
      where: { wishId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async listSurprises(
    wishIds: string[],
    ctx?: PersistenceContext,
  ): Promise<WishSurpriseRecord[]> {
    if (wishIds.length === 0) {
      return [];
    }
    const rows = await WishSurpriseModel.findAll({
      where: { wishId: { [Op.in]: wishIds } },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(surpriseToDomain);
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await WishMatchModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    await WishModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}

function matchToDomain(row: WishMatchModel): WishMatchRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    firstWishId: row.firstWishId,
    secondWishId: row.secondWishId,
    similarity: row.similarity,
    status: row.status as MatchStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function surpriseToDomain(row: WishSurpriseModel): WishSurpriseRecord {
  return {
    wishId: row.wishId,
    plannerUserId: row.plannerUserId,
    status: row.status as SurpriseStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
