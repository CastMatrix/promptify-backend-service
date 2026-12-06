import pino from 'pino';
import { UniqueConstraintError } from 'sequelize';
import { ZodError, z } from 'zod';
import { buildLoggerOptions, REDACT_PATHS } from '@/config/logger';
import { createJwtSigningConfig } from '@/config/jwt';
import { loadEnv } from '@/config/env';
import { Argon2PasswordHasher } from '@/modules/auth/infrastructure/security/argon2-password-hasher';
import { JwtTokenService } from '@/modules/auth/infrastructure/security/jwt-token-service';
import { GoogleOAuthClientImpl } from '@/modules/auth/infrastructure/oauth/google-oauth-client';
import { normalizeError } from '@/shared/errors/map-error';
import { NotFoundError } from '@/shared/errors/app-error';
import { toPaginationMeta } from '@/shared/application/services/pagination';
import { registerBodySchema } from '@/modules/auth/presentation/validators/auth.validators';
import { listUsersQuerySchema } from '@/modules/users/presentation/validators/user.validators';
import { processEmailNotification } from '@/jobs/process-email-notification';
import { authorizePermissions } from '@/shared/presentation/middleware/authorize';

const env = loadEnv({
  NODE_ENV: 'test',
  PORT: '3001',
  APP_URL: 'http://localhost:3001',
  DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:5432/promptify_test',
  REDIS_URL: 'redis://127.0.0.1:6379',
  JWT_ACCESS_SECRET: 'test-access-secret-must-be-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-must-be-at-least-32-chars',
  GOOGLE_CLIENT_ID: 'test-google-client.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:3001/api/v1/auth/google/callback',
  CORS_ORIGINS: 'http://localhost:3001',
  ARGON2_MEMORY_COST: '4096',
  ARGON2_TIME_COST: '1',
  ARGON2_PARALLELISM: '1',
  LOG_LEVEL: 'info',
});

describe('security services', () => {
  it('hashes passwords with argon2id and verifies them', async () => {
    const hasher = await Argon2PasswordHasher.create({
      memoryCost: 4096,
      timeCost: 1,
      parallelism: 1,
    });
    const hashed = await hasher.hash('Sup3r-Secret!');
    expect(hashed).toContain('argon2id');
    await expect(hasher.verify(hashed, 'Sup3r-Secret!')).resolves.toBe(true);
    await expect(hasher.verify(hashed, 'wrong-password')).resolves.toBe(false);
    expect(hasher.dummyHash).toContain('argon2id');
  });

  it('signs and verifies access tokens with an explicit algorithm', () => {
    const service = new JwtTokenService(createJwtSigningConfig(env));
    const token = service.signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      sid: '22222222-2222-4222-8222-222222222222',
    });
    expect(token.split('.')).toHaveLength(3);
    expect(service.verifyAccessToken(token)).toEqual({
      sub: '11111111-1111-4111-8111-111111111111',
      sid: '22222222-2222-4222-8222-222222222222',
    });
    expect(() => service.verifyAccessToken(`${token}tampered`)).toThrow(/Invalid access token/);
    const refresh = service.generateRefreshToken();
    expect(service.hashRefreshToken(refresh)).toHaveLength(64);
    expect(refresh).not.toBe(service.hashRefreshToken(refresh));
  });

  it('builds a Google authorization URL without exposing the client secret', () => {
    const client = new GoogleOAuthClientImpl(env.google);
    const url = new URL(client.buildAuthorizationUrl('state-value'));
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('state')).toBe('state-value');
    expect(url.searchParams.get('client_id')).toBe(env.google.clientId);
    expect(url.toString()).not.toContain(env.google.clientSecret);
  });

  it('redacts passwords and tokens', () => {
    expect(REDACT_PATHS).toEqual(
      expect.arrayContaining(['password', 'req.headers.authorization', 'refreshToken']),
    );
    const lines: string[] = [];
    const logger = pino(buildLoggerOptions({ ...env, isDevelopment: false }), {
      write(chunk: string) {
        lines.push(chunk);
      },
    });
    logger.info({ password: 'Sup3r-Secret!', accessToken: 'secret-token' }, 'login attempt');
    const output = lines.join('');
    expect(output).not.toContain('Sup3r-Secret!');
    expect(output).not.toContain('secret-token');
    expect(output).toContain('[REDACTED]');
  });
});

describe('error mapping and validation', () => {
  it('hides database details and preserves operational errors', () => {
    const unique = new UniqueConstraintError({
      message: 'duplicate key value violates users_email_active_unique SELECT secret',
      errors: [],
      fields: { email: 'ada@example.com' },
    });
    const mapped = normalizeError(unique, { exposeInternalMessage: false });
    expect(mapped.statusCode).toBe(409);
    expect(JSON.stringify(mapped)).not.toContain('ada@example.com');
    expect(JSON.stringify(mapped)).not.toContain('SELECT');

    const notFound = normalizeError(new NotFoundError('User not found'), {
      exposeInternalMessage: false,
    });
    expect(notFound.statusCode).toBe(404);
    expect(notFound.code).toBe('NOT_FOUND');

    const zod = new ZodError(z.string().safeParse(1).error?.issues ?? []);
    expect(normalizeError(zod, { exposeInternalMessage: false }).code).toBe('VALIDATION_ERROR');
    expect(
      normalizeError(new Error('SELECT * FROM users'), { exposeInternalMessage: false }).message,
    ).toBe('An unexpected error occurred');
  });

  it('rejects unexpected registration fields, weak passwords, and unsafe sort fields', () => {
    expect(
      registerBodySchema.safeParse({
        name: 'Ada',
        email: 'a@b.co',
        password: 'short',
        role: 'admin',
      }).success,
    ).toBe(false);
    expect(
      listUsersQuerySchema.safeParse({ sortBy: 'passwordHash', sortOrder: 'DESC' }).success,
    ).toBe(false);
    const parsed = listUsersQuerySchema.parse({ page: '2', limit: '10', sortOrder: 'asc' });
    expect(parsed).toMatchObject({ page: 2, limit: 10, sortBy: 'createdAt', sortOrder: 'ASC' });
    expect(toPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      limit: 10,
      totalItems: 25,
      totalPages: 3,
    });
  });

  it('denies requests that lack the required permission', () => {
    const next = jest.fn();
    const middleware = authorizePermissions('users:read');
    middleware(
      {
        auth: {
          userId: 'u',
          sessionId: 's',
          roles: ['user'],
          permissions: new Set(['roles:manage']),
        },
      } as never,
      {} as never,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });
});

describe('email notification processor', () => {
  it('processes a job once and releases the idempotency key on failure', async () => {
    const keys = new Set<string>();
    const store = {
      async acquire(key: string) {
        if (keys.has(key)) return false;
        keys.add(key);
        return true;
      },
      async release(key: string) {
        keys.delete(key);
      },
    };
    const logger = pino({ level: 'silent' });
    const job = {
      type: 'welcome' as const,
      userId: 'user-1',
      to: 'ada@example.com',
      idempotencyKey: 'welcome:user-1',
    };
    await processEmailNotification(job, store, logger);
    await processEmailNotification(job, store, logger);
    expect(keys.size).toBe(1);

    keys.clear();
    await expect(
      processEmailNotification({ ...job, type: 'other' as 'welcome' }, store, logger),
    ).rejects.toThrow(/Unsupported/);
    expect(keys.size).toBe(0);
  });
});
