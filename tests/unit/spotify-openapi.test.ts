import { loadEnv } from '@/config/env';
import { buildOpenApiSpec } from '@/config/swagger';
import { SPOTIFY_OPERATIONS } from '@/modules/spotify/domain/catalog';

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
  SPOTIFY_ENABLED: 'true',
};

describe('Spotify OpenAPI', () => {
  it('publishes the account routes and every catalog operation', () => {
    const spec = buildOpenApiSpec(loadEnv(validEnv)) as {
      tags: Array<{ name: string }>;
      paths: Record<string, Record<string, { tags?: string[] }>>;
    };
    const paths = spec.paths;

    expect(spec.tags.map((tag) => tag.name)).toContain('Spotify');
    expect(paths['/api/v1/spotify/connect']?.post?.tags).toEqual(['Spotify']);
    expect(paths['/api/v1/spotify/callback']?.get?.tags).toEqual(['Spotify']);
    expect(paths['/api/v1/spotify/connection']?.get?.tags).toEqual(['Spotify']);
    expect(paths['/api/v1/spotify/connection']?.delete?.tags).toEqual(['Spotify']);
    expect(paths['/api/v1/spotify/operations']?.get?.tags).toEqual(['Spotify']);

    for (const operation of SPOTIFY_OPERATIONS) {
      const item = paths[`/api/v1/spotify${operation.path}`]?.[operation.method];
      expect(item?.tags).toEqual(['Spotify']);
    }
  });
});
