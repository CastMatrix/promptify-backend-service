import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import {
  isFoilTheme,
  type FoilTheme,
  type ScratchPhase,
  type ScratchSessionRecord,
  type ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';
import type {
  ScratchSessionRepository,
  ScratchSurpriseRepository,
} from '@/modules/couples/domain/repositories/scratch-repository';
import {
  ScratchSessionModel,
  ScratchSurpriseModel,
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

function sessionToDomain(row: ScratchSessionRow): ScratchSessionRecord {
  const phase: ScratchPhase =
    row.phase === 'active' || row.phase === 'revealed' ? row.phase : 'idle';
  const foilTheme: FoilTheme = isFoilTheme(row.foilTheme) ? row.foilTheme : 'gold';
  const percent = count(row.scratchPercent);
  return {
    homeId: row.homeId,
    phase,
    surpriseId: row.surpriseId ?? null,
    surpriseText: row.surpriseText ?? null,
    surpriseCategory: row.surpriseCategory ?? '',
    foilTheme,
    scratchPercent: percent > 100 ? 100 : percent,
    dealtByUserId: row.dealtByUserId ?? null,
    revealedByUserId: row.revealedByUserId ?? null,
    roundsPlayed: count(row.roundsPlayed),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeScratchSurpriseRepository implements ScratchSurpriseRepository {
  async listSurprises(ctx?: PersistenceContext): Promise<ScratchSurpriseRecord[]> {
    const rows = await ScratchSurpriseModel.findAll({
      transaction: unwrapTransaction(ctx),
    });
    return rows.map(row => surpriseToDomain(row.get()));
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

  async upsertSession(
    record: ScratchSessionRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    const values: ScratchSessionRow = {
      homeId: record.homeId,
      phase: record.phase,
      surpriseId: record.surpriseId,
      surpriseText: record.surpriseText,
      surpriseCategory: record.surpriseCategory,
      foilTheme: record.foilTheme,
      scratchPercent: record.scratchPercent,
      dealtByUserId: record.dealtByUserId,
      revealedByUserId: record.revealedByUserId,
      roundsPlayed: record.roundsPlayed,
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
    await ScratchSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
