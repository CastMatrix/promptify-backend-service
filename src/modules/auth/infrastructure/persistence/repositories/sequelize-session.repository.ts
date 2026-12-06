import { Op } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import { Session } from '@/modules/auth/domain/entities/session';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import { SessionModel } from '@/modules/auth/infrastructure/persistence/models/auth.model';

function toDomain(row: SessionModel): Session {
  return Session.reconstitute({
    id: row.id,
    userId: row.userId,
    revokedAt: row.revokedAt,
    revokedReason: row.revokedReason,
    expiresAt: row.expiresAt,
    userAgent: row.userAgent,
    ipAddress: row.ipAddress,
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class SequelizeSessionRepository implements SessionRepository {
  async findById(id: string, ctx?: PersistenceContext): Promise<Session | null> {
    const row = await SessionModel.findByPk(id, { transaction: unwrapTransaction(ctx) });
    return row ? toDomain(row) : null;
  }

  async findByIdForUpdate(id: string, ctx: PersistenceContext): Promise<Session | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await SessionModel.findByPk(id, {
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    return row ? toDomain(row) : null;
  }

  async save(session: Session, ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    const values = {
      id: session.id,
      userId: session.userId,
      revokedAt: session.revoked,
      revokedReason: session.reason,
      expiresAt: session.expiresAt,
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      lastUsedAt: session.lastUsed,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
    const existing = await SessionModel.findByPk(session.id, { transaction });
    if (!existing) {
      await SessionModel.create(values, { transaction });
      return;
    }
    existing.set(values);
    await existing.save({ transaction });
  }

  async revoke(id: string, reason: string, now: Date, ctx?: PersistenceContext): Promise<void> {
    await SessionModel.update(
      { revokedAt: now, revokedReason: reason, updatedAt: now },
      { where: { id, revokedAt: { [Op.is]: null } }, transaction: unwrapTransaction(ctx) },
    );
  }

  async revokeAllForUser(
    userId: string,
    reason: string,
    now: Date,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await SessionModel.update(
      { revokedAt: now, revokedReason: reason, updatedAt: now },
      { where: { userId, revokedAt: { [Op.is]: null } }, transaction: unwrapTransaction(ctx) },
    );
  }
}
