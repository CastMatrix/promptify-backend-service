import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';

export class Logout {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      sessions: SessionRepository;
      refreshTokens: RefreshTokenRepository;
    },
  ) {}

  async execute(sessionId: string): Promise<void> {
    const now = new Date();
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.sessions.revoke(sessionId, 'logout', now, ctx);
      await this.dependencies.refreshTokens.revokeActiveBySession(sessionId, now, ctx);
    });
  }
}

export class LogoutAll {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      sessions: SessionRepository;
      refreshTokens: RefreshTokenRepository;
    },
  ) {}

  async execute(userId: string): Promise<void> {
    const now = new Date();
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.sessions.revokeAllForUser(userId, 'logout_all', now, ctx);
      await this.dependencies.refreshTokens.revokeActiveByUser(userId, now, ctx);
    });
  }
}
