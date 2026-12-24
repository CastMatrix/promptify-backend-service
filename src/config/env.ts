import { z } from 'zod';
import { isDuration } from '@/shared/utils/duration';

const PLACEHOLDER =
  /^(change[-_]?me|changeme|replace[-_]?me|secret|password|your-google-client-id|your-google-client-secret|xxx+)$/i;

const durationString = z
  .string()
  .trim()
  .refine(isDuration, 'Expected a duration such as 15m, 12h, or 7d');

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    APP_URL: z.string().url(),
    API_PREFIX: z
      .string()
      .trim()
      .regex(/^\/api\/v\d+$/, 'API_PREFIX must look like /api/v1')
      .default('/api/v1'),
    DATABASE_URL: z.string().min(1),
    DATABASE_SSL: z.enum(['true', 'false']).default('false'),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    DATABASE_POOL_MIN: z.coerce.number().int().min(0).max(50).default(0),
    DATABASE_POOL_ACQUIRE_MS: z.coerce.number().int().min(1000).max(120_000).default(10_000),
    DATABASE_POOL_IDLE_MS: z.coerce.number().int().min(1000).max(120_000).default(10_000),
    DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(5_000),
    DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(120_000).default(15_000),
    REDIS_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: durationString.default('15m'),
    JWT_REFRESH_EXPIRES_IN: durationString.default('7d'),
    JWT_ISSUER: z.string().trim().min(1).default('promptify-backend'),
    JWT_AUDIENCE: z.string().trim().min(1).default('promptify-api'),
    JWT_ACCESS_PRIVATE_KEY: z.string().optional(),
    JWT_ACCESS_PUBLIC_KEY: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().trim().min(1),
    GOOGLE_CLIENT_SECRET: z.string().trim().min(1),
    GOOGLE_CALLBACK_URL: z.string().url(),
    OAUTH_SUCCESS_REDIRECT_URL: z.string().url().optional(),
    OAUTH_FAILURE_REDIRECT_URL: z.string().url().optional(),
    SPOTIFY_CLIENT_ID: z.string().trim().min(1).optional(),
    SPOTIFY_CLIENT_SECRET: z.string().trim().min(1).optional(),
    SPOTIFY_REDIRECT_URI: z.string().url().optional(),
    SPOTIFY_SUCCESS_REDIRECT_URL: z.string().url().optional(),
    SPOTIFY_FAILURE_REDIRECT_URL: z.string().url().optional(),
    SPOTIFY_ENABLED: z.enum(['true', 'false']).default('false'),
    VINYL_RECORDS_ENABLED: z.enum(['true', 'false']).default('true'),
    LISTEN_TOGETHER_ENABLED: z.enum(['true', 'false']).default('true'),
    LOCATION_SHARING_ENABLED: z.enum(['true', 'false']).default('false'),
    BATTERY_TOGETHER_ENABLED: z.enum(['true', 'false']).default('true'),
    DECISION_ROULETTE_ENABLED: z.enum(['true', 'false']).default('true'),
    TIME_CAPSULES_ENABLED: z.enum(['true', 'false']).default('true'),
    SPECIAL_MOMENTS_ENABLED: z.enum(['true', 'false']).default('true'),
    WATCH_PARTY_ENABLED: z.enum(['true', 'false']).default('true'),
    WALKIE_TALKIE_ENABLED: z.enum(['true', 'false']).default('true'),
    TRIVIA_QUIZ_ENABLED: z.enum(['true', 'false']).default('true'),
    TELEPATHY_ENABLED: z.enum(['true', 'false']).default('true'),
    SCRATCH_OFF_ENABLED: z.enum(['true', 'false']).default('true'),
    SPLIT_SNAP_ENABLED: z.enum(['true', 'false']).default('true'),
    CODRAW_ENABLED: z.enum(['true', 'false']).default('true'),
    WISHLIST_ENABLED: z.enum(['true', 'false']).default('true'),
    MEMORY_MAP_ENABLED: z.enum(['true', 'false']).default('true'),
    NOMINATIM_USER_AGENT: z.string().trim().min(1).default('Promptify/1.0 (couple-app)'),
    WEATHER_PROVIDER: z.enum(['demo', 'open-meteo']).default('demo'),
    STORAGE_DRIVER: z.enum(['s3', 'local']).optional(),
    LOCAL_STORAGE_DIR: z.string().trim().min(1).default('storage'),
    S3_BUCKET: z.string().trim().min(3).optional(),
    S3_REGION: z.string().trim().min(1).optional(),
    S3_ENDPOINT: z.string().url().optional(),
    S3_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
    S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
    MEDIA_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(43_200).default(3600),
    FCM_PROJECT_ID: z.string().trim().min(1).optional(),
    FCM_SERVICE_ACCOUNT_JSON: z.string().trim().min(1).optional(),
    REALTIME_PATH: z
      .string()
      .trim()
      .regex(/^\/[A-Za-z0-9._/-]*$/, 'REALTIME_PATH must start with /')
      .default('/socket.io'),
    CORS_ORIGINS: z.string().trim().min(1),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    ARGON2_MEMORY_COST: z.coerce.number().int().min(8).max(1_048_576),
    ARGON2_TIME_COST: z.coerce.number().int().min(1).max(10),
    ARGON2_PARALLELISM: z.coerce.number().int().min(1).max(16),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    COOKIE_SECURE: z.enum(['true', 'false']).optional(),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_DOMAIN: z.string().trim().min(1).optional(),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(900_000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(100_000).default(300),
    RATE_LIMIT_LOGIN_MAX: z.coerce.number().int().min(1).max(10_000).default(10),
    RATE_LIMIT_REGISTER_MAX: z.coerce.number().int().min(1).max(10_000).default(5),
    RATE_LIMIT_REFRESH_MAX: z.coerce.number().int().min(1).max(10_000).default(30),
    RATE_LIMIT_JOIN_MAX: z.coerce.number().int().min(1).max(10_000).default(10),
    RATE_LIMIT_PREFIX: z.string().trim().min(1).default('rl:'),
    BODY_LIMIT: z.string().trim().min(1).default('2mb'),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
    WORKERS_ENABLED: z.enum(['true', 'false']).optional(),
    SWAGGER_ENABLED: z.enum(['true', 'false']).optional(),
    REFRESH_REUSE_GRACE_MS: z.coerce.number().int().min(0).max(60_000).default(10_000),
    PERMISSION_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),
    BULLMQ_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
    BULLMQ_BACKOFF_MS: z.coerce.number().int().min(100).max(300_000).default(1_000),
    BULLMQ_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
    BULLMQ_JOB_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
    ADMIN_SEED_EMAIL: z.string().email().optional(),
    ADMIN_SEED_PASSWORD: z.string().min(12).max(128).optional(),
  })
  .superRefine((value, ctx) => {
    const secureEnv = value.NODE_ENV === 'production' || value.NODE_ENV === 'staging';

    if (!/^postgres(ql)?:\/\//.test(value.DATABASE_URL)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL must be a postgres:// or postgresql:// URL',
      });
    }
    if (!/^rediss?:\/\//.test(value.REDIS_URL)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REDIS_URL'],
        message: 'REDIS_URL must be a redis:// or rediss:// URL',
      });
    }

    const origins = value.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (origins.length === 0 || origins.includes('*')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must be a comma-separated allowlist and cannot contain *',
      });
    }
    for (const origin of origins) {
      try {
        const parsed = new URL(origin);
        if (parsed.pathname !== '/' && parsed.pathname !== '') {
          throw new Error('path');
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGINS'],
          message: `Invalid CORS origin "${origin}"`,
        });
      }
    }

    if (value.DATABASE_POOL_MIN > value.DATABASE_POOL_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_POOL_MIN'],
        message: 'DATABASE_POOL_MIN cannot exceed DATABASE_POOL_MAX',
      });
    }

    const privateKey = normalizePem(value.JWT_ACCESS_PRIVATE_KEY);
    const publicKey = normalizePem(value.JWT_ACCESS_PUBLIC_KEY);
    if (Boolean(privateKey) !== Boolean(publicKey)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_PRIVATE_KEY'],
        message: 'JWT_ACCESS_PRIVATE_KEY and JWT_ACCESS_PUBLIC_KEY must be set together',
      });
    }
    if (privateKey && !privateKey.includes('BEGIN')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_PRIVATE_KEY'],
        message: 'JWT_ACCESS_PRIVATE_KEY must be a PEM private key',
      });
    }
    if (publicKey && !publicKey.includes('BEGIN')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_PUBLIC_KEY'],
        message: 'JWT_ACCESS_PUBLIC_KEY must be a PEM public key',
      });
    }

    if (value.COOKIE_SAME_SITE === 'none') {
      const secure = value.COOKIE_SECURE ? value.COOKIE_SECURE === 'true' : secureEnv;
      if (!secure) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SAME_SITE'],
          message: 'COOKIE_SAME_SITE=none requires COOKIE_SECURE=true',
        });
      }
    }

    if (secureEnv) {
      for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
        if (PLACEHOLDER.test(value[key]) || value[key].toLowerCase().includes('change-me')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} uses an insecure placeholder`,
          });
        }
      }
      if (
        PLACEHOLDER.test(value.GOOGLE_CLIENT_ID) ||
        PLACEHOLDER.test(value.GOOGLE_CLIENT_SECRET)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GOOGLE_CLIENT_ID'],
          message: 'Google OAuth credentials must be replaced before staging or production',
        });
      }
      if (value.COOKIE_SECURE === 'false') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE cannot be false in staging or production',
        });
      }
      if (value.ARGON2_MEMORY_COST < 19456 || value.ARGON2_TIME_COST < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ARGON2_MEMORY_COST'],
          message:
            'Production Argon2id parameters must be at least memoryCost 19456 and timeCost 2',
        });
      }
      if (
        value.SPOTIFY_CLIENT_ID &&
        (PLACEHOLDER.test(value.SPOTIFY_CLIENT_ID) ||
          PLACEHOLDER.test(value.SPOTIFY_CLIENT_SECRET ?? '') ||
          value.SPOTIFY_CLIENT_ID.toLowerCase().includes('your-spotify'))
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SPOTIFY_CLIENT_ID'],
          message: 'Spotify credentials must be replaced before staging or production',
        });
      }
    }

    const spotifyValues = [
      value.SPOTIFY_CLIENT_ID,
      value.SPOTIFY_CLIENT_SECRET,
      value.SPOTIFY_REDIRECT_URI,
    ];
    const spotifyCount = spotifyValues.filter(Boolean).length;
    if (spotifyCount > 0 && spotifyCount < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SPOTIFY_CLIENT_ID'],
        message:
          'SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, and SPOTIFY_REDIRECT_URI must be set together',
      });
    }
    if (
      (value.SPOTIFY_SUCCESS_REDIRECT_URL || value.SPOTIFY_FAILURE_REDIRECT_URL) &&
      spotifyCount < 3
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SPOTIFY_REDIRECT_URI'],
        message: 'Spotify redirect URLs require Spotify client credentials',
      });
    }
    if (secureEnv && value.SPOTIFY_ENABLED === 'true' && spotifyCount < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SPOTIFY_ENABLED'],
        message:
          'SPOTIFY_ENABLED=true requires Spotify client credentials in staging or production',
      });
    }

    const storageDriver = value.STORAGE_DRIVER ?? (secureEnv ? 's3' : 'local');
    if (storageDriver === 'local' && secureEnv) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STORAGE_DRIVER'],
        message:
          'STORAGE_DRIVER=local is for development and tests. Use s3 in staging or production',
      });
    }
    if (
      storageDriver === 's3' &&
      value.VINYL_RECORDS_ENABLED === 'true' &&
      (!value.S3_BUCKET || !value.S3_REGION)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_BUCKET'],
        message: 'S3_BUCKET and S3_REGION are required when vinyl records use S3',
      });
    }
    if (Boolean(value.S3_ACCESS_KEY_ID) !== Boolean(value.S3_SECRET_ACCESS_KEY)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_ACCESS_KEY_ID'],
        message: 'S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together',
      });
    }

    if (Boolean(value.FCM_PROJECT_ID) !== Boolean(value.FCM_SERVICE_ACCOUNT_JSON)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FCM_PROJECT_ID'],
        message: 'FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_JSON must be set together',
      });
    }
    if (value.FCM_SERVICE_ACCOUNT_JSON && !readServiceAccount(value.FCM_SERVICE_ACCOUNT_JSON)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FCM_SERVICE_ACCOUNT_JSON'],
        message:
          'FCM_SERVICE_ACCOUNT_JSON must be service account JSON (or base64 of it) with client_email and private_key',
      });
    }

    if (Boolean(value.ADMIN_SEED_EMAIL) !== Boolean(value.ADMIN_SEED_PASSWORD)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ADMIN_SEED_EMAIL'],
        message: 'ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD must be set together',
      });
    }
  });

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'staging' | 'production';
  isProduction: boolean;
  isStaging: boolean;
  isTest: boolean;
  isDevelopment: boolean;
  port: number;
  appUrl: string;
  apiPrefix: string;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  databaseUrl: string;
  redisUrl: string;
  trustProxy: number;
  bodyLimit: string;
  shutdownTimeoutMs: number;
  workersEnabled: boolean;
  swaggerEnabled: boolean;
  exposeInternalErrors: boolean;
  database: {
    ssl: boolean;
    poolMax: number;
    poolMin: number;
    poolAcquireMs: number;
    poolIdleMs: number;
    connectionTimeoutMs: number;
    statementTimeoutMs: number;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
    issuer: string;
    audience: string;
    accessPrivateKey: string | null;
    accessPublicKey: string | null;
    algorithm: 'RS256' | 'HS256';
  };
  google: {
    clientId: string;
    clientSecret: string;
    callbackUrl: string;
    successRedirectUrl: string | null;
    failureRedirectUrl: string | null;
  };
  spotify: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    successRedirectUrl: string | null;
    failureRedirectUrl: string | null;
  } | null;
  features: FeatureFlagsConfig;
  storage: StorageConfig;
  mediaUrlTtlSeconds: number;
  fcm: { projectId: string; clientEmail: string; privateKey: string } | null;
  realtimePath: string;
  geocoding: { userAgent: string };
  weatherProvider: 'demo' | 'open-meteo';
  corsOrigins: string[];
  argon2: {
    memoryCost: number;
    timeCost: number;
    parallelism: number;
  };
  cookies: {
    secure: boolean;
    sameSite: 'lax' | 'strict' | 'none';
    domain?: string;
    refreshPath: string;
    oauthStateTtlMs: number;
  };
  rateLimit: {
    windowMs: number;
    max: number;
    loginMax: number;
    registerMax: number;
    refreshMax: number;
    joinMax: number;
    prefix: string;
  };
  refreshReuseGraceMs: number;
  permissionCacheTtlSeconds: number;
  bullmq: {
    attempts: number;
    backoffMs: number;
    concurrency: number;
    jobTimeoutMs: number;
  };
  adminSeed: {
    email: string | null;
    password: string | null;
  };
}

/** Product switches. The mobile app reads these from GET /app-config, so a backend env change turns a feature on or off. */
export interface FeatureFlagsConfig {
  spotify: boolean;
  vinylRecords: boolean;
  listenTogether: boolean;
  locationSharing: boolean;
  batteryTogether: boolean;
  decisionRoulette: boolean;
  timeCapsules: boolean;
  specialMoments: boolean;
  watchParty: boolean;
  walkieTalkie: boolean;
  coupleTrivia: boolean;
  telepathy: boolean;
  scratchOff: boolean;
  splitSnap: boolean;
  coDraw: boolean;
  wishlist: boolean;
  memoryMap: boolean;
}

export type StorageConfig =
  | {
      driver: 's3';
      bucket: string;
      region: string;
      endpoint: string | null;
      accessKeyId: string | null;
      secretAccessKey: string | null;
      forcePathStyle: boolean;
    }
  | { driver: 'local'; directory: string }
  | { driver: 'none' };

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

function readServiceAccount(raw: string): ServiceAccount | null {
  const candidates = [raw];
  if (!raw.trimStart().startsWith('{')) {
    candidates.push(Buffer.from(raw, 'base64').toString('utf8'));
  }
  for (const text of candidates) {
    try {
      const parsed = JSON.parse(text) as Partial<ServiceAccount>;
      if (typeof parsed.client_email === 'string' && typeof parsed.private_key === 'string') {
        return { client_email: parsed.client_email, private_key: parsed.private_key };
      }
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

function normalizePem(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const normalized = value.replace(/\\n/g, '\n').trim();
  return normalized.length > 0 ? normalized : null;
}

function blankToUndefined(source: NodeJS.ProcessEnv): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, value === '' ? undefined : value]),
  );
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = environmentSchema.safeParse(blankToUndefined(source));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  const env = parsed.data;
  const secureEnv = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
  const privateKey = normalizePem(env.JWT_ACCESS_PRIVATE_KEY);
  const publicKey = normalizePem(env.JWT_ACCESS_PUBLIC_KEY);
  const cookieSecure = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : secureEnv;
  const workersEnabled = env.WORKERS_ENABLED
    ? env.WORKERS_ENABLED === 'true'
    : env.NODE_ENV !== 'test';
  const swaggerEnabled = env.SWAGGER_ENABLED
    ? env.SWAGGER_ENABLED === 'true'
    : env.NODE_ENV === 'development';
  const vinylRecords = env.VINYL_RECORDS_ENABLED === 'true';
  const storageDriver = env.STORAGE_DRIVER ?? (secureEnv ? 's3' : 'local');
  const storage: StorageConfig = !vinylRecords
    ? { driver: 'none' }
    : storageDriver === 'local'
      ? { driver: 'local', directory: env.LOCAL_STORAGE_DIR }
      : {
          driver: 's3',
          bucket: env.S3_BUCKET as string,
          region: env.S3_REGION as string,
          endpoint: env.S3_ENDPOINT ?? null,
          accessKeyId: env.S3_ACCESS_KEY_ID ?? null,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? null,
          forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
        };
  const serviceAccount = env.FCM_SERVICE_ACCOUNT_JSON
    ? readServiceAccount(env.FCM_SERVICE_ACCOUNT_JSON)
    : null;

  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    isStaging: env.NODE_ENV === 'staging',
    isTest: env.NODE_ENV === 'test',
    isDevelopment: env.NODE_ENV === 'development',
    port: env.PORT,
    appUrl: env.APP_URL.replace(/\/$/, ''),
    apiPrefix: env.API_PREFIX,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    redisUrl: env.REDIS_URL,
    trustProxy: env.TRUST_PROXY,
    bodyLimit: env.BODY_LIMIT,
    shutdownTimeoutMs: env.SHUTDOWN_TIMEOUT_MS,
    workersEnabled,
    swaggerEnabled,
    exposeInternalErrors: env.NODE_ENV === 'development',
    database: {
      ssl: env.DATABASE_SSL === 'true',
      poolMax: env.DATABASE_POOL_MAX,
      poolMin: env.DATABASE_POOL_MIN,
      poolAcquireMs: env.DATABASE_POOL_ACQUIRE_MS,
      poolIdleMs: env.DATABASE_POOL_IDLE_MS,
      connectionTimeoutMs: env.DATABASE_CONNECTION_TIMEOUT_MS,
      statementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS,
    },
    jwt: {
      accessSecret: env.JWT_ACCESS_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      accessPrivateKey: privateKey,
      accessPublicKey: publicKey,
      algorithm: privateKey && publicKey ? 'RS256' : 'HS256',
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackUrl: env.GOOGLE_CALLBACK_URL,
      successRedirectUrl: env.OAUTH_SUCCESS_REDIRECT_URL ?? null,
      failureRedirectUrl: env.OAUTH_FAILURE_REDIRECT_URL ?? null,
    },
    spotify:
      env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET && env.SPOTIFY_REDIRECT_URI
        ? {
            clientId: env.SPOTIFY_CLIENT_ID,
            clientSecret: env.SPOTIFY_CLIENT_SECRET,
            redirectUri: env.SPOTIFY_REDIRECT_URI,
            successRedirectUrl: env.SPOTIFY_SUCCESS_REDIRECT_URL ?? null,
            failureRedirectUrl: env.SPOTIFY_FAILURE_REDIRECT_URL ?? null,
          }
        : null,
    features: {
      spotify: env.SPOTIFY_ENABLED === 'true',
      vinylRecords,
      listenTogether: vinylRecords && env.LISTEN_TOGETHER_ENABLED === 'true',
      locationSharing: env.LOCATION_SHARING_ENABLED === 'true',
      batteryTogether: env.BATTERY_TOGETHER_ENABLED === 'true',
      decisionRoulette: env.DECISION_ROULETTE_ENABLED === 'true',
      timeCapsules: env.TIME_CAPSULES_ENABLED === 'true',
      specialMoments: env.SPECIAL_MOMENTS_ENABLED === 'true',
      watchParty: env.WATCH_PARTY_ENABLED === 'true',
      walkieTalkie: env.WALKIE_TALKIE_ENABLED === 'true',
      coupleTrivia: env.TRIVIA_QUIZ_ENABLED === 'true',
      telepathy: env.TELEPATHY_ENABLED === 'true',
      scratchOff: env.SCRATCH_OFF_ENABLED === 'true',
      splitSnap: env.SPLIT_SNAP_ENABLED === 'true',
      coDraw: env.CODRAW_ENABLED === 'true',
      wishlist: env.WISHLIST_ENABLED === 'true',
      memoryMap: env.MEMORY_MAP_ENABLED === 'true',
    },
    storage,
    mediaUrlTtlSeconds: env.MEDIA_URL_TTL_SECONDS,
    fcm:
      env.FCM_PROJECT_ID && serviceAccount
        ? {
            projectId: env.FCM_PROJECT_ID,
            clientEmail: serviceAccount.client_email,
            privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
          }
        : null,
    realtimePath: env.REALTIME_PATH,
    geocoding: { userAgent: env.NOMINATIM_USER_AGENT },
    weatherProvider: env.WEATHER_PROVIDER,
    corsOrigins: env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    argon2: {
      memoryCost: env.ARGON2_MEMORY_COST,
      timeCost: env.ARGON2_TIME_COST,
      parallelism: env.ARGON2_PARALLELISM,
    },
    cookies: {
      secure: cookieSecure,
      sameSite: env.COOKIE_SAME_SITE,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
      refreshPath: `${env.API_PREFIX}/auth`,
      oauthStateTtlMs: 10 * 60 * 1000,
    },
    rateLimit: {
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      loginMax: env.RATE_LIMIT_LOGIN_MAX,
      registerMax: env.RATE_LIMIT_REGISTER_MAX,
      refreshMax: env.RATE_LIMIT_REFRESH_MAX,
      joinMax: env.RATE_LIMIT_JOIN_MAX,
      prefix: env.RATE_LIMIT_PREFIX,
    },
    refreshReuseGraceMs: env.REFRESH_REUSE_GRACE_MS,
    permissionCacheTtlSeconds: env.PERMISSION_CACHE_TTL_SECONDS,
    bullmq: {
      attempts: env.BULLMQ_ATTEMPTS,
      backoffMs: env.BULLMQ_BACKOFF_MS,
      concurrency: env.BULLMQ_CONCURRENCY,
      jobTimeoutMs: env.BULLMQ_JOB_TIMEOUT_MS,
    },
    adminSeed: {
      email: env.ADMIN_SEED_EMAIL?.trim().toLowerCase() ?? null,
      password: env.ADMIN_SEED_PASSWORD ?? null,
    },
  };
}
