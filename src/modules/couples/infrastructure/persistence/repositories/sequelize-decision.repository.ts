import { Op, type Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  DecideAskKind,
  DecisionIdeaRecord,
  DecisionSpinEventRecord,
  DecisionStateRecord,
} from '@/modules/couples/domain/decision';
import type { DecisionRepository } from '@/modules/couples/domain/repositories/decision-repository';
import {
  DecisionIdeaModel,
  DecisionSpinEventModel,
  DecisionStateModel,
  type DecisionIdeaRow,
  type DecisionSpinEventRow,
  type DecisionStateRow,
} from '@/modules/couples/infrastructure/persistence/models/decision.model';

function ideaToDomain(row: DecisionIdeaRow): DecisionIdeaRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    userId: row.userId,
    title: row.title,
    revealedAt: row.revealedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function spinEventToDomain(row: DecisionSpinEventRow): DecisionSpinEventRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    spinRound: row.spinRound,
    winnerIdeaId: row.winnerIdeaId,
    winnerUserId: row.winnerUserId,
    winnerTitle: row.winnerTitle,
    spunByUserId: row.spunByUserId,
    settledAt: row.settledAt,
    createdAt: row.createdAt,
    options: Array.isArray(row.options) ? row.options : [],
  };
}

function stateToDomain(row: DecisionStateRow): DecisionStateRecord {
  return {
    homeId: row.homeId,
    pendingKind: (row.pendingKind as DecideAskKind | null) ?? null,
    pendingByUserId: row.pendingByUserId,
    accepted: row.accepted,
    lastWinnerIdeaId: row.lastWinnerIdeaId,
    spinRound: row.spinRound,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeDecisionRepository implements DecisionRepository {
  constructor(sequelize: Sequelize) {
    void sequelize;
  }

  async insertIdea(record: DecisionIdeaRecord, ctx?: PersistenceContext): Promise<void> {
    await DecisionIdeaModel.create(
      { ...record },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listIdeasByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<DecisionIdeaRecord[]> {
    const rows = await DecisionIdeaModel.findAll({
      where: { homeId },
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ideaToDomain(row.get()));
  }

  async findIdeaById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<DecisionIdeaRecord | null> {
    const row = await DecisionIdeaModel.findByPk(id, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? ideaToDomain(row.get()) : null;
  }

  async deleteIdeaById(id: string, ctx?: PersistenceContext): Promise<void> {
    await DecisionIdeaModel.destroy({
      where: { id },
      transaction: unwrapTransaction(ctx),
    });
  }

  async markIdeaRevealed(
    id: string,
    at: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await DecisionIdeaModel.update(
      { revealedAt: at, updatedAt: at },
      { where: { id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async deleteIdeasByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await DecisionIdeaModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async findStateByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<DecisionStateRecord | null> {
    const row = await DecisionStateModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? stateToDomain(row.get()) : null;
  }

  async upsertState(record: DecisionStateRecord, ctx?: PersistenceContext): Promise<void> {
    const values: DecisionStateRow = {
      homeId: record.homeId,
      pendingKind: record.pendingKind,
      pendingByUserId: record.pendingByUserId,
      accepted: record.accepted,
      lastWinnerIdeaId: record.lastWinnerIdeaId,
      spinRound: record.spinRound,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await DecisionStateModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      // Keep the original creation time; only the ceremony state moves.
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await DecisionStateModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteStateByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await DecisionStateModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async insertSpinEvent(
    record: DecisionSpinEventRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await DecisionSpinEventModel.create(
      {
        id: record.id,
        homeId: record.homeId,
        spinRound: record.spinRound,
        winnerIdeaId: record.winnerIdeaId,
        winnerUserId: record.winnerUserId,
        winnerTitle: record.winnerTitle,
        spunByUserId: record.spunByUserId,
        settledAt: record.settledAt,
        createdAt: record.createdAt,
        options: record.options,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listSpinEventsByHomeId(
    homeId: string,
    input: { limit: number; beforeSettledAt?: Date; beforeId?: string },
    ctx?: PersistenceContext,
  ): Promise<DecisionSpinEventRecord[]> {
    const cursor =
      input.beforeSettledAt && input.beforeId
        ? {
            [Op.or]: [
              { settledAt: { [Op.lt]: input.beforeSettledAt } },
              {
                settledAt: input.beforeSettledAt,
                id: { [Op.lt]: input.beforeId },
              },
            ],
          }
        : {};
    const rows = await DecisionSpinEventModel.findAll({
      where: { homeId, ...cursor },
      order: [
        ['settledAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: input.limit,
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => spinEventToDomain(row.get()));
  }

  async deleteSpinEventsByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await DecisionSpinEventModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
