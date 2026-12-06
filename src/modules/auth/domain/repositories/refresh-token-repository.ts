import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { RefreshToken } from '@/modules/auth/domain/entities/refresh-token';

export interface RefreshTokenRepository {
  findByHashForUpdate(tokenHash: string, ctx: PersistenceContext): Promise<RefreshToken | null>;
  save(token: RefreshToken, ctx?: PersistenceContext): Promise<void>;
  markRotated(
    input: { id: string; replacedById: string; now: Date },
    ctx: PersistenceContext,
  ): Promise<boolean>;
  revokeActiveBySession(sessionId: string, now: Date, ctx?: PersistenceContext): Promise<void>;
  revokeActiveByUser(userId: string, now: Date, ctx?: PersistenceContext): Promise<void>;
}
