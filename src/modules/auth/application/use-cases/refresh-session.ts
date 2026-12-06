import { randomUUID } from 'node:crypto';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { EventDispatcher } from '@/events/event-dispatcher';
import { DomainException } from '@/shared/domain/domain-exception';
import { AuthenticationError, AuthorizationError } from '@/shared/errors/app-error';
import { RefreshToken } from '@/modules/auth/domain/entities/refresh-token';
import { RefreshTokenReuseDetectedEvent } from '@/modules/auth/domain/events/refresh-token-reuse-detected.event';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import type { TokenService } from '@/modules/auth/application/interfaces/token-service';
import type { AuthResult } from '@/modules/auth/application/dto/auth-result';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { toCurrentUserDto } from '@/modules/users/application/dto/user.dto';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';

const INVALID_REFRESH = 'Invalid refresh token';

type RefreshOutcome =
  | { type: 'ok'; result: AuthResult }
  | { type: 'reuse'; userId: string; sessionId: string }
  | { type: 'rejected'; error: AuthenticationError | AuthorizationError };

export class RefreshSession {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      users: UserRepository;
      sessions: SessionRepository;
      refreshTokens: RefreshTokenRepository;
      tokens: TokenService;
      roles: RoleRepository;
      events: EventDispatcher;
      accessExpiresIn: string;
      reuseGraceMs: number;
    },
  ) {}

  async execute(rawToken: string): Promise<AuthResult> {
    const tokenHash = this.dependencies.tokens.hashRefreshToken(rawToken);
    const outcome = await this.dependencies.unitOfWork.execute((ctx) =>
      this.rotate(tokenHash, ctx),
    );

    if (outcome.type === 'reuse') {
      await this.dependencies.events.dispatch(
        new RefreshTokenReuseDetectedEvent(outcome.userId, outcome.sessionId),
      );
      throw new AuthenticationError(INVALID_REFRESH);
    }
    if (outcome.type === 'rejected') {
      throw outcome.error;
    }
    return outcome.result;
  }

  private async rotate(tokenHash: string, ctx: PersistenceContext): Promise<RefreshOutcome> {
    const now = new Date();
    const existing = await this.dependencies.refreshTokens.findByHashForUpdate(tokenHash, ctx);
    if (!existing) {
      return { type: 'rejected', error: new AuthenticationError(INVALID_REFRESH) };
    }

    const session = await this.dependencies.sessions.findByIdForUpdate(existing.sessionId, ctx);
    if (!session) {
      return { type: 'rejected', error: new AuthenticationError(INVALID_REFRESH) };
    }

    if (existing.revoked || session.revoked) {
      const withinGrace =
        this.dependencies.reuseGraceMs > 0 &&
        existing.revoked !== null &&
        existing.replacedBy !== null &&
        session.revoked === null &&
        now.getTime() - existing.revoked.getTime() <= this.dependencies.reuseGraceMs;

      if (!withinGrace) {
        await this.dependencies.sessions.revoke(session.id, 'reuse_detected', now, ctx);
        await this.dependencies.refreshTokens.revokeActiveBySession(session.id, now, ctx);
        return { type: 'reuse', userId: existing.userId, sessionId: session.id };
      }
      return {
        type: 'rejected',
        error: new AuthenticationError('Refresh token has already been rotated'),
      };
    }

    if (existing.expiresAt.getTime() <= now.getTime() || !session.isActive(now)) {
      return { type: 'rejected', error: new AuthenticationError(INVALID_REFRESH) };
    }

    const user = await this.dependencies.users.findById(existing.userId, ctx);
    if (!user) {
      return { type: 'rejected', error: new AuthenticationError(INVALID_REFRESH) };
    }

    try {
      user.ensureCanAuthenticate();
    } catch (error) {
      if (error instanceof DomainException && error.code === 'ACCOUNT_DISABLED') {
        return {
          type: 'rejected',
          error: new AuthorizationError('Account is disabled', null, { cause: error }),
        };
      }
      return {
        type: 'rejected',
        error: new AuthenticationError(INVALID_REFRESH, null, { cause: error }),
      };
    }

    const newId = randomUUID();
    const rawRefreshToken = this.dependencies.tokens.generateRefreshToken();
    const replacement = RefreshToken.issue({
      id: newId,
      sessionId: session.id,
      userId: user.id,
      tokenHash: this.dependencies.tokens.hashRefreshToken(rawRefreshToken),
      expiresAt: session.expiresAt,
      now,
    });
    // Insert the replacement before pointing the old row at it. The self-FK
    // on replaced_by_id cannot reference a row that does not exist yet.
    await this.dependencies.refreshTokens.save(replacement, ctx);

    const rotated = await this.dependencies.refreshTokens.markRotated(
      { id: existing.id, replacedById: newId, now },
      ctx,
    );
    if (!rotated) {
      await this.dependencies.sessions.revoke(session.id, 'reuse_detected', now, ctx);
      await this.dependencies.refreshTokens.revokeActiveBySession(session.id, now, ctx);
      return { type: 'reuse', userId: existing.userId, sessionId: session.id };
    }

    session.markUsed(now);
    await this.dependencies.sessions.save(session, ctx);

    const profile = await this.dependencies.roles.getAccessProfile(user.id, ctx);
    return {
      type: 'ok',
      result: {
        user: toCurrentUserDto(user, profile),
        accessToken: this.dependencies.tokens.signAccessToken({ sub: user.id, sid: session.id }),
        refreshToken: rawRefreshToken,
        expiresIn: this.dependencies.accessExpiresIn,
      },
    };
  }
}
