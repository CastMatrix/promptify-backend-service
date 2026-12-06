import { loadEnv } from '@/config/env';

const validEnv = {
  NODE_ENV: 'test',
  PORT: '3001',
  APP_URL: 'http://localhost:3001',
  DATABASE_URL: 'postgres://postgres:postgres@127.0.0.1:5432/promptify_test',
  REDIS_URL: 'redis://127.0.0.1:6379',
  JWT_ACCESS_SECRET: 'test-access-secret-must-be-at-least-32-chars',
  JWT_REFRESH_SECRET: 'test-refresh-secret-must-be-at-least-32-chars',
  GOOGLE_CLIENT_ID: 'test-google-client-id',
  GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:3001/api/v1/auth/google/callback',
  CORS_ORIGINS: 'http://localhost:3001',
  ARGON2_MEMORY_COST: '4096',
  ARGON2_TIME_COST: '1',
  ARGON2_PARALLELISM: '1',
};

describe('loadEnv', () => {
  it('parses a valid environment', () => {
    const config = loadEnv(validEnv);
    expect(config.port).toBe(3001);
    expect(config.apiPrefix).toBe('/api/v1');
    expect(config.jwt.algorithm).toBe('HS256');
    expect(config.corsOrigins).toEqual(['http://localhost:3001']);
    expect(config.workersEnabled).toBe(false);
  });

  it('selects RS256 when both PEM keys are present', () => {
    const config = loadEnv({
      ...validEnv,
      JWT_ACCESS_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----',
      JWT_ACCESS_PUBLIC_KEY: '-----BEGIN PUBLIC KEY-----\\nabc\\n-----END PUBLIC KEY-----',
    });
    expect(config.jwt.algorithm).toBe('RS256');
    expect(config.jwt.accessPrivateKey).toContain('\n');
  });

  it('fails fast when a required secret is missing', () => {
    expect(() => loadEnv({ ...validEnv, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects wildcard CORS and insecure production secrets', () => {
    expect(() => loadEnv({ ...validEnv, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change-me',
        JWT_REFRESH_SECRET: 'another-production-secret-value-32',
        GOOGLE_CLIENT_ID: 'real-client-id',
        GOOGLE_CLIENT_SECRET: 'real-client-secret',
        ARGON2_MEMORY_COST: '19456',
        ARGON2_TIME_COST: '2',
        COOKIE_SECURE: 'true',
        SWAGGER_ENABLED: 'false',
      }),
    ).toThrow(/insecure placeholder/);
  });
});
