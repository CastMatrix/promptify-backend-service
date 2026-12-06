import { randomUUID } from 'node:crypto';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { clip } from '@/shared/utils/strings';
import { addDuration } from '@/shared/utils/duration';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';
import { Session } from '@/modules/auth/domain/entities/session';
import { RefreshToken } from '@/modules/auth/domain/entities/refresh-token';
import type { TokenService } from '@/modules/auth/application/interfaces/token-service';
import type { AuthResult, ClientMetadata } from '@/modules/auth/application/dto/auth-result';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { User } from '@/modules/users/domain/entities/user';
import { toCurrentUserDto } from '@/modules/users/application/dto/user.dto';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';

export class SessionIssuer {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      users: UserRepository;
      sessions: SessionRepository;
      refreshTokens: RefreshTokenRepository;
      tokens: TokenService;
      roles: RoleRepository;
      refreshExpiresIn: string;
      accessExpiresIn: string;
    },
  ) {}

  async issue(user: User, meta: ClientMetadata): Promise<AuthResult> {
    const now = new Date();
    user.recordLogin(now);
    const sessionId = randomUUID();
    const refreshId = randomUUID();
    const rawRefreshToken = this.dependencies.tokens.generateRefreshToken();
    const expiresAt = addDuration(now, this.dependencies.refreshExpiresIn);
    const session = Session.open({
      id: sessionId,
      userId: user.id,
      expiresAt,
      userAgent: clip(meta.userAgent, 512),
      ipAddress: clip(meta.ipAddress, 64),
      now,
    });
    const refreshToken = RefreshToken.issue({
      id: refreshId,
      sessionId,
      userId: user.id,
      tokenHash: this.dependencies.tokens.hashRefreshToken(rawRefreshToken),
      expiresAt,
      now,
    });

    await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.sessions.save(session, ctx);
      await this.dependencies.refreshTokens.save(refreshToken, ctx);
      await this.dependencies.users.save(user, ctx);
    });

    const profile = await this.dependencies.roles.getAccessProfile(user.id);
    return {
      user: toCurrentUserDto(user, profile),
      accessToken: this.dependencies.tokens.signAccessToken({ sub: user.id, sid: sessionId }),
      refreshToken: rawRefreshToken,
      expiresIn: this.dependencies.accessExpiresIn,
    };
  }
}
