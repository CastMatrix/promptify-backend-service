import { Op } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import { RefreshToken } from '@/modules/auth/domain/entities/refresh-token';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';
import { RefreshTokenModel } from '@/modules/auth/infrastructure/persistence/models/auth.model';

function toDomain(row: RefreshTokenModel): RefreshToken {
  return RefreshToken.reconstitute({
    id: row.id,
    sessionId: row.sessionId,
    userId: row.userId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    replacedById: row.replacedById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class SequelizeRefreshTokenRepository implements RefreshTokenRepository {
  async findByHashForUpdate(
    tokenHash: string,
    ctx: PersistenceContext,
  ): Promise<RefreshToken | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await RefreshTokenModel.findOne({
      where: { tokenHash },
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    return row ? toDomain(row) : null;
  }

  async save(token: RefreshToken, ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    await RefreshTokenModel.create(
      {
        id: token.id,
        sessionId: token.sessionId,
        userId: token.userId,
        tokenHash: token.tokenHash,
        expiresAt: token.expiresAt,
        revokedAt: token.revoked,
        replacedById: token.replacedBy,
        createdAt: token.createdAt,
        updatedAt: token.updatedAt,
      },
      { transaction },
    );
  }

  async markRotated(
    input: { id: string; replacedById: string; now: Date },
    ctx: PersistenceContext,
  ): Promise<boolean> {
    const [updated] = await RefreshTokenModel.update(
      { revokedAt: input.now, replacedById: input.replacedById, updatedAt: input.now },
      {
        where: { id: input.id, revokedAt: { [Op.is]: null } },
        transaction: unwrapTransaction(ctx),
      },
    );
    return updated === 1;
  }

  async revokeActiveBySession(
    sessionId: string,
    now: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await RefreshTokenModel.update(
      { revokedAt: now, updatedAt: now },
      {
        where: { sessionId, revokedAt: { [Op.is]: null } },
        transaction: unwrapTransaction(ctx),
      },
    );
  }

  async revokeActiveByUser(userId: string, now: Date, ctx?: PersistenceContext): Promise<void> {
    await RefreshTokenModel.update(
      { revokedAt: now, updatedAt: now },
      {
        where: { userId, revokedAt: { [Op.is]: null } },
        transaction: unwrapTransaction(ctx),
      },
    );
  }
}
