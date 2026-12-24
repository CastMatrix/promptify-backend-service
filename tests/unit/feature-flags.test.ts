import type { NextFunction, Request, Response } from 'express';
import { loadEnv } from '@/config/env';
import { buildOpenApiSpec } from '@/config/swagger';
import { FeatureDisabledError } from '@/shared/errors/app-error';
import { requireFeature } from '@/shared/presentation/middleware/require-feature';
import { GetAppConfig } from '@/modules/app-config/application/use-cases/get-app-config';
import { VINYL_LIMITS } from '@/modules/vinyl/domain/rules';

const baseEnv = {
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

function run(middleware: ReturnType<typeof requireFeature>): unknown {
  let received: unknown = 'not called';
  const next: NextFunction = (error?: unknown) => {
    received = error;
  };
  middleware({} as Request, {} as Response, next);
  return received;
}

describe('feature flags', () => {
  it('keeps Spotify off and vinyl on by default', () => {
    const config = loadEnv(baseEnv);
    expect(config.features).toEqual({
      spotify: false,
      vinylRecords: true,
      listenTogether: true,
      locationSharing: false,
      batteryTogether: true,
      decisionRoulette: true,
      timeCapsules: true,
      specialMoments: true,
      watchParty: true,
      walkieTalkie: true,
      coupleTrivia: true,
      telepathy: true,
      scratchOff: true,
      splitSnap: true,
      coDraw: true,
      wishlist: true,
      memoryMap: true,
    });
    expect(config.storage).toEqual({ driver: 'local', directory: 'storage' });
  });

  it('turns Spotify on with one variable', () => {
    expect(loadEnv({ ...baseEnv, SPOTIFY_ENABLED: 'true' }).features.spotify).toBe(true);
  });

  it('turns Listen Together and storage off with vinyl records', () => {
    const config = loadEnv({ ...baseEnv, VINYL_RECORDS_ENABLED: 'false' });
    expect(config.features).toMatchObject({ vinylRecords: false, listenTogether: false });
    expect(config.storage).toEqual({ driver: 'none' });
  });

  it('requires a bucket and region for S3 storage', () => {
    expect(() => loadEnv({ ...baseEnv, STORAGE_DRIVER: 's3' })).toThrow(/S3_BUCKET/);
    const config = loadEnv({
      ...baseEnv,
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'promptify-media',
      S3_REGION: 'ap-south-1',
    });
    expect(config.storage).toMatchObject({ driver: 's3', bucket: 'promptify-media' });
  });

  it('rejects requests under a disabled feature with FEATURE_DISABLED', () => {
    expect(run(requireFeature(true, 'Spotify'))).toBeUndefined();
    const error = run(requireFeature(false, 'Spotify'));
    expect(error).toBeInstanceOf(FeatureDisabledError);
    expect(error).toMatchObject({ statusCode: 404, code: 'FEATURE_DISABLED' });
  });

  it('publishes flags and vinyl limits to the app', () => {
    const view = new GetAppConfig({
      features: {
        spotify: false,
        vinylRecords: true,
        listenTogether: true,
        locationSharing: false,
        batteryTogether: false,
        decisionRoulette: false,
        timeCapsules: false,
        specialMoments: false,
        watchParty: false,
        walkieTalkie: false,
        coupleTrivia: false,
        telepathy: false,
        scratchOff: false,
        splitSnap: false,
        coDraw: false,
        wishlist: false,
        memoryMap: false,
      },
      realtimePath: '/socket.io',
      vinylLimits: VINYL_LIMITS,
    }).execute();
    expect(view.features.spotify).toBe(false);
    expect(view.realtime).toEqual({ enabled: true, path: '/socket.io' });
    expect(view.vinyl?.maxTracksPerSide).toBe(4);

    const off = new GetAppConfig({
      features: {
        spotify: false,
        vinylRecords: false,
        listenTogether: false,
        locationSharing: false,
        batteryTogether: false,
        decisionRoulette: false,
        timeCapsules: false,
        specialMoments: false,
        watchParty: false,
        walkieTalkie: false,
        coupleTrivia: false,
        telepathy: false,
        scratchOff: false,
        splitSnap: false,
        coDraw: false,
        wishlist: false,
        memoryMap: false,
      },
      realtimePath: '/socket.io',
      vinylLimits: VINYL_LIMITS,
    }).execute();
    expect(off.vinyl).toBeNull();
    expect(off.realtime.enabled).toBe(false);

    const locationOnly = new GetAppConfig({
      features: {
        spotify: false,
        vinylRecords: false,
        listenTogether: false,
        locationSharing: true,
        batteryTogether: false,
        decisionRoulette: false,
        timeCapsules: false,
        specialMoments: false,
        watchParty: false,
        walkieTalkie: false,
        coupleTrivia: false,
        telepathy: false,
        scratchOff: false,
        splitSnap: false,
        coDraw: false,
        wishlist: false,
        memoryMap: false,
      },
      realtimePath: '/socket.io',
      vinylLimits: VINYL_LIMITS,
    }).execute();
    expect(locationOnly.realtime.enabled).toBe(true);
  });

  it('documents Spotify only while it is enabled', () => {
    const paths = (env: Record<string, string>) =>
      Object.keys(buildOpenApiSpec(loadEnv(env)).paths as Record<string, unknown>);
    expect(paths(baseEnv).some((path) => path.includes('/spotify'))).toBe(false);
    expect(
      paths({ ...baseEnv, SPOTIFY_ENABLED: 'true' }).some((path) => path.includes('/spotify')),
    ).toBe(true);
  });
});
