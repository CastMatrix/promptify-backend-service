import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { SessionTerminator } from '@/modules/users/application/interfaces/session-terminator';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';

export class AuthSessionTerminator implements SessionTerminator {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async revokeAllForUser(
    userId: string,
    reason: string,
    now: Date,
    ctx: PersistenceContext,
  ): Promise<void> {
    await this.sessions.revokeAllForUser(userId, reason, now, ctx);
    await this.refreshTokens.revokeActiveByUser(userId, now, ctx);
  }
}
