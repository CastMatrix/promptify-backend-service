import { randomUUID } from 'node:crypto';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import {
  persistenceContextBrand,
  type PersistenceContext,
} from '@/shared/domain/persistence-context';
import { ConflictError } from '@/shared/errors/app-error';
import { InProcessEventDispatcher } from '@/events/event-dispatcher';
import { ROLE_USER } from '@/shared/constants/auth';
import { RegisterUser } from '@/modules/auth/application/use-cases/register-user';
import { LoginUser } from '@/modules/auth/application/use-cases/login-user';
import { RefreshSession } from '@/modules/auth/application/use-cases/refresh-session';
import { SessionIssuer } from '@/modules/auth/application/services/session-issuer';
import type { PasswordHasher } from '@/modules/auth/application/interfaces/password-hasher';
import type { TokenService } from '@/modules/auth/application/interfaces/token-service';
import { RefreshToken } from '@/modules/auth/domain/entities/refresh-token';
import { Session } from '@/modules/auth/domain/entities/session';
import type { RefreshTokenRepository } from '@/modules/auth/domain/repositories/refresh-token-repository';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { User } from '@/modules/users/domain/entities/user';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';
import pino from 'pino';

const context = { [persistenceContextBrand]: true } as PersistenceContext;
const unitOfWork: UnitOfWork = { execute: (work) => work(context) };
const logger = pino({ level: 'silent' });

function hasher(): PasswordHasher {
  return {
    dummyHash: 'dummy-hash',
    hash: async () => 'hashed-password',
    verify: async (passwordHash, password) =>
      passwordHash === 'hashed-password' && password === 'Sup3r-Secret!',
  };
}

function tokens(): TokenService & { hashes: Map<string, string> } {
  const hashes = new Map<string, string>();
  let counter = 0;
  return {
    hashes,
    signAccessToken: (claims) => `access.${claims.sub}.${claims.sid}`,
    verifyAccessToken: () => ({ sub: 'user', sid: 'session' }),
    generateRefreshToken: () => {
      counter += 1;
      const raw = `refresh-token-${counter}-padding`;
      hashes.set(raw, `hash-${counter}`);
      return raw;
    },
    hashRefreshToken: (token) => hashes.get(token) ?? `hash:${token}`,
  };
}

describe('register and login use cases', () => {
  it('registers a user with the default role and never accepts an admin role from input', async () => {
    const users = new Map<string, User>();
    const userRepository = {
      async findById(id: string) {
        return users.get(id) ?? null;
      },
      async findByEmail(email: string) {
        return [...users.values()].find((user) => user.emailAddress === email) ?? null;
      },
      async list() {
        return { items: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } };
      },
      async save(user: User) {
        users.set(user.id, user);
      },
    } satisfies UserRepository;

    const roleRepository = {
      async findByName(name: string) {
        return name === ROLE_USER
          ? { id: 'role-user', name, description: 'user', isSystem: true, permissions: [] }
          : null;
      },
      async getAccessProfile() {
        return { roles: [ROLE_USER], permissions: [] };
      },
      async assign() {
        return undefined;
      },
    } as unknown as RoleRepository;

    const tokenService = tokens();
    const issuer = new SessionIssuer({
      unitOfWork,
      users: userRepository,
      sessions: { save: async () => undefined } as unknown as SessionRepository,
      refreshTokens: { save: async () => undefined } as unknown as RefreshTokenRepository,
      tokens: tokenService,
      roles: roleRepository,
      refreshExpiresIn: '7d',
      accessExpiresIn: '15m',
    });
    const events = new InProcessEventDispatcher(logger);
    const dispatched: string[] = [];
    events.register('user.registered', {
      async handle(event) {
        dispatched.push(event.eventName);
      },
    });

    const useCase = new RegisterUser({
      unitOfWork,
      users: userRepository,
      roles: roleRepository,
      passwordHasher: hasher(),
      sessionIssuer: issuer,
      events,
    });

    const result = await useCase.execute(
      { name: 'Ada Lovelace', email: 'ADA@example.com', password: 'Sup3r-Secret!' },
      { userAgent: 'jest', ipAddress: '127.0.0.1' },
    );

    expect(result.user.email).toBe('ada@example.com');
    expect(result.user.roles).toEqual(['user']);
    expect(result.accessToken).toContain('access.');
    expect(dispatched).toEqual(['user.registered']);
    expect(users.size).toBe(1);

    await expect(
      useCase.execute(
        { name: 'Ada Lovelace', email: 'ada@example.com', password: 'Sup3r-Secret!' },
        { userAgent: null, ipAddress: null },
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('returns a generic error for unknown users and wrong passwords', async () => {
    const stored = User.register({
      id: randomUUID(),
      email: 'ada@example.com',
      name: 'Ada',
      passwordHash: 'hashed-password',
    });
    const userRepository = {
      findByEmail: async (email: string) => (email === stored.emailAddress ? stored : null),
    } as unknown as UserRepository;
    const useCase = new LoginUser({
      users: userRepository,
      passwordHasher: hasher(),
      sessionIssuer: {
        issue: async () => ({ user: {}, accessToken: 'a', refreshToken: 'b', expiresIn: '15m' }),
      } as unknown as SessionIssuer,
    });

    await expect(
      useCase.execute(
        { email: 'missing@example.com', password: 'Sup3r-Secret!' },
        { userAgent: null, ipAddress: null },
      ),
    ).rejects.toThrow('Invalid email or password');
    await expect(
      useCase.execute(
        { email: 'ada@example.com', password: 'wrong-password' },
        { userAgent: null, ipAddress: null },
      ),
    ).rejects.toThrow('Invalid email or password');
  });
});

describe('refresh token reuse', () => {
  it('rotates a token and revokes the family when the old token is presented again', async () => {
    const user = User.register({
      id: randomUUID(),
      email: 'ada@example.com',
      name: 'Ada',
      passwordHash: 'hashed-password',
    });
    const session = Session.open({
      id: randomUUID(),
      userId: user.id,
      expiresAt: new Date(Date.now() + 86_400_000),
      userAgent: null,
      ipAddress: null,
    });
    let current = RefreshToken.issue({
      id: randomUUID(),
      sessionId: session.id,
      userId: user.id,
      tokenHash: 'hash:original',
      expiresAt: session.expiresAt,
    });
    const byHash = new Map<string, RefreshToken>([[current.tokenHash, current]]);
    let revokedSession = false;

    const refreshTokens: RefreshTokenRepository = {
      async findByHashForUpdate(hash) {
        return byHash.get(hash) ?? null;
      },
      async save(token) {
        byHash.set(token.tokenHash, token);
        current = token;
      },
      async markRotated(input) {
        const existing = [...byHash.values()].find((token) => token.id === input.id);
        if (!existing || existing.revoked) {
          return false;
        }
        const revoked = RefreshToken.reconstitute({
          id: existing.id,
          sessionId: existing.sessionId,
          userId: existing.userId,
          tokenHash: existing.tokenHash,
          expiresAt: existing.expiresAt,
          revokedAt: input.now,
          replacedById: input.replacedById,
          createdAt: existing.createdAt,
          updatedAt: input.now,
        });
        byHash.set(existing.tokenHash, revoked);
        return true;
      },
      async revokeActiveBySession() {
        return undefined;
      },
      async revokeActiveByUser() {
        return undefined;
      },
    };
    const sessions = {
      async save() {
        return undefined;
      },
      async findByIdForUpdate() {
        return revokedSession
          ? Session.reconstitute({
              id: session.id,
              userId: session.userId,
              revokedAt: new Date(),
              revokedReason: 'reuse_detected',
              expiresAt: session.expiresAt,
              userAgent: null,
              ipAddress: null,
              lastUsedAt: session.lastUsed,
              createdAt: session.createdAt,
              updatedAt: session.updatedAt,
            })
          : session;
      },
      async revoke() {
        revokedSession = true;
      },
    } as unknown as SessionRepository;

    const tokenService = tokens();
    tokenService.hashes.set('original-refresh-token-value', 'hash:original');
    const events = new InProcessEventDispatcher(logger);
    const reuseEvents: string[] = [];
    events.register('auth.refresh_token_reuse_detected', {
      async handle(event) {
        reuseEvents.push(event.eventName);
      },
    });

    const useCase = new RefreshSession({
      unitOfWork,
      users: { findById: async () => user } as unknown as UserRepository,
      sessions,
      refreshTokens,
      tokens: tokenService,
      roles: {
        getAccessProfile: async () => ({ roles: ['user'], permissions: [] }),
      } as unknown as RoleRepository,
      events,
      accessExpiresIn: '15m',
      reuseGraceMs: 0,
    });

    const rotated = await useCase.execute('original-refresh-token-value');
    expect(rotated.refreshToken).not.toBe('original-refresh-token-value');

    await expect(useCase.execute('original-refresh-token-value')).rejects.toThrow(
      'Invalid refresh token',
    );
    expect(reuseEvents).toEqual(['auth.refresh_token_reuse_detected']);
    expect(revokedSession).toBe(true);
  });
});
