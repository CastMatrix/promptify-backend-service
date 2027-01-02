import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import {
  isFoilTheme,
  isScratchCardType,
  isScratchOccasion,
  type FoilTheme,
  type ScratchCardType,
  type ScratchOccasion,
  type ScratchPhase,
  type ScratchRevealRecord,
  type ScratchSessionRecord,
  type ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';
import type {
  ScratchSessionRepository,
  ScratchSurpriseRepository,
} from '@/modules/couples/domain/repositories/scratch-repository';
import {
  ScratchRevealModel,
  ScratchSessionModel,
  ScratchSurpriseModel,
  type ScratchRevealRow,
  type ScratchSessionRow,
  type ScratchSurpriseRow,
} from '@/modules/couples/infrastructure/persistence/models/scratch.model';

function surpriseToDomain(row: ScratchSurpriseRow): ScratchSurpriseRecord {
  return {
    id: row.id,
    text: row.text,
    category: row.category,
  };
}

function count(value: number): number {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function percent(value: number): number {
  const next = count(value);
  return next > 100 ? 100 : next;
}

function mask(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const cells = new Set<number>();
  for (const cell of value) {
    if (typeof cell === 'number' && Number.isInteger(cell) && cell >= 0) {
      cells.add(cell);
    }
  }
  return [...cells].sort((left, right) => left - right);
}

function sessionToDomain(row: ScratchSessionRow): ScratchSessionRecord {
  const phase: ScratchPhase =
    row.phase === 'active' || row.phase === 'revealed' ? row.phase : 'idle';
  const foilTheme: FoilTheme = isFoilTheme(row.foilTheme) ? row.foilTheme : 'gold';
  return {
    homeId: row.homeId,
    phase,
    surpriseId: row.surpriseId ?? null,
    surpriseText: row.surpriseText ?? null,
    surpriseCategory: row.surpriseCategory ?? '',
    foilTheme,
    scratchPercent: percent(row.scratchPercent),
    creatorScratchPercent: percent(row.creatorScratchPercent ?? 0),
    invitedScratchPercent: percent(row.invitedScratchPercent ?? 0),
    scratchMask: mask(row.scratchMask),
    dealtByUserId: row.dealtByUserId ?? null,
    revealedByUserId: row.revealedByUserId ?? null,
    roundsPlayed: count(row.roundsPlayed),
    cardType: isScratchCardType(row.cardType) ? row.cardType : 'shared_random',
    recipientUserId: row.recipientUserId ?? null,
    occasion: isScratchOccasion(row.occasion) ? row.occasion : null,
    dailyKey: row.dailyKey ?? null,
    lastDailyKey: row.lastDailyKey ?? null,
    timezone: row.timezone ?? null,
    creatorBirthday: row.creatorBirthday ?? null,
    invitedBirthday: row.invitedBirthday ?? null,
    resetRequestedByUserId: row.resetRequestedByUserId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function revealToDomain(row: ScratchRevealRow): ScratchRevealRecord {
  const foilTheme: FoilTheme = isFoilTheme(row.foilTheme) ? row.foilTheme : 'gold';
  const cardType: ScratchCardType = isScratchCardType(row.cardType)
    ? row.cardType
    : 'shared_random';
  const occasion: ScratchOccasion | null = isScratchOccasion(row.occasion) ? row.occasion : null;
  return {
    id: row.id,
    homeId: row.homeId,
    surpriseText: row.surpriseText,
    surpriseCategory: row.surpriseCategory ?? '',
    cardType,
    occasion,
    foilTheme,
    dealtByUserId: row.dealtByUserId ?? null,
    revealedByUserId: row.revealedByUserId ?? null,
    creatorScratchPercent: percent(row.creatorScratchPercent ?? 0),
    invitedScratchPercent: percent(row.invitedScratchPercent ?? 0),
    revealedAt: row.revealedAt,
    createdAt: row.createdAt,
  };
}

export class SequelizeScratchSurpriseRepository implements ScratchSurpriseRepository {
  async listSurprises(ctx?: PersistenceContext): Promise<ScratchSurpriseRecord[]> {
    const rows = await ScratchSurpriseModel.findAll({
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => surpriseToDomain(row.get()));
  }
}

export class SequelizeScratchSessionRepository implements ScratchSessionRepository {
  async findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<ScratchSessionRecord | null> {
    const row = await ScratchSessionModel.findByPk(homeId, {
      transaction: unwrapTransaction(ctx),
    });
    return row ? sessionToDomain(row.get()) : null;
  }

  async upsertSession(record: ScratchSessionRecord, ctx?: PersistenceContext): Promise<void> {
    const values: ScratchSessionRow = {
      homeId: record.homeId,
      phase: record.phase,
      surpriseId: record.surpriseId,
      surpriseText: record.surpriseText,
      surpriseCategory: record.surpriseCategory,
      foilTheme: record.foilTheme,
      scratchPercent: record.scratchPercent,
      creatorScratchPercent: record.creatorScratchPercent,
      invitedScratchPercent: record.invitedScratchPercent,
      scratchMask: record.scratchMask,
      dealtByUserId: record.dealtByUserId,
      revealedByUserId: record.revealedByUserId,
      roundsPlayed: record.roundsPlayed,
      cardType: record.cardType,
      recipientUserId: record.recipientUserId,
      occasion: record.occasion,
      dailyKey: record.dailyKey,
      lastDailyKey: record.lastDailyKey,
      timezone: record.timezone,
      creatorBirthday: record.creatorBirthday,
      invitedBirthday: record.invitedBirthday,
      resetRequestedByUserId: record.resetRequestedByUserId,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
    const existing = await ScratchSessionModel.findByPk(record.homeId, {
      transaction: unwrapTransaction(ctx),
    });
    if (existing) {
      // Keep the original creation time; only the session state moves.
      await existing.update(
        { ...values, createdAt: existing.createdAt },
        { transaction: unwrapTransaction(ctx) },
      );
    } else {
      await ScratchSessionModel.create(values, { transaction: unwrapTransaction(ctx) });
    }
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await ScratchRevealModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    await ScratchSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async insertReveal(record: ScratchRevealRecord, ctx?: PersistenceContext): Promise<void> {
    await ScratchRevealModel.create(
      {
        id: record.id,
        homeId: record.homeId,
        surpriseText: record.surpriseText,
        surpriseCategory: record.surpriseCategory,
        cardType: record.cardType,
        occasion: record.occasion,
        foilTheme: record.foilTheme,
        dealtByUserId: record.dealtByUserId,
        revealedByUserId: record.revealedByUserId,
        creatorScratchPercent: record.creatorScratchPercent,
        invitedScratchPercent: record.invitedScratchPercent,
        revealedAt: record.revealedAt,
        createdAt: record.createdAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listReveals(
    homeId: string,
    limit: number,
    ctx?: PersistenceContext,
  ): Promise<ScratchRevealRecord[]> {
    const rows = await ScratchRevealModel.findAll({
      where: { homeId },
      order: [['revealedAt', 'DESC']],
      limit,
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => revealToDomain(row.get()));
  }
}
