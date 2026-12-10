import { isIP } from 'node:net';
import type { Redis } from 'ioredis';
import rateLimit, { type Options } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import type { Request } from 'express';
import { RateLimitError } from '@/shared/errors/app-error';

function redisStore(redis: Redis, prefix: string): RedisStore {
  return new RedisStore({
    prefix,
    sendCommand: async (...command: string[]) => {
      const [name, ...args] = command;
      if (!name) {
        throw new Error('Redis rate-limit command is missing');
      }
      const result: unknown = await redis.call(name, ...args);
      return result as RedisReply;
    },
  });
}

function normalizeIp(ip: string | undefined): string {
  if (!ip) {
    return 'unknown';
  }
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (isIP(mapped) === 4) {
      return mapped;
    }
  }
  return ip;
}

function emailFromBody(req: Request): string {
  const body = req.body as { email?: unknown } | undefined;
  return typeof body?.email === 'string' ? body.email.trim().toLowerCase() : 'unknown';
}

function buildLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
  keyByEmail: boolean,
): ReturnType<typeof rateLimit> {
  const options: Partial<Options> = {
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: false,
    store: redisStore(redis, prefix),
    ...(keyByEmail
      ? {
          keyGenerator: (req: Request) => `${normalizeIp(req.ip)}:${emailFromBody(req)}`,
        }
      : {}),
    handler: (_req: Request, _res, next) => {
      next(new RateLimitError());
    },
  };
  return rateLimit(options);
}

export function createGlobalRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  return buildLimiter(redis, `${prefix}global:`, limit, windowMs, false);
}

export function createLoginRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  return buildLimiter(redis, `${prefix}login:`, limit, windowMs, true);
}

export function createRegisterRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  return buildLimiter(redis, `${prefix}register:`, limit, windowMs, true);
}

export function createRefreshRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  return buildLimiter(redis, `${prefix}refresh:`, limit, windowMs, false);
}

/** Couple invite joins are limited per authenticated user, not per IP. */
export const JOIN_HOME_WINDOW_MS = 15 * 60 * 1000;

export function createJoinHomeRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  const options: Partial<Options> = {
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: false,
    store: redisStore(redis, `${prefix}couple-join:`),
    keyGenerator: (req: Request) => req.auth?.userId ?? normalizeIp(req.ip),
    handler: (_req: Request, _res, next) => {
      next(new RateLimitError());
    },
  };
  return rateLimit(options);
}

/** Spotify Web API calls are limited per authenticated user. */
export const SPOTIFY_CALL_MAX = 120;
export const SPOTIFY_WINDOW_MS = 15 * 60 * 1000;

/** Signed upload URLs for vinyl audio and photos, per authenticated user. */
export const VINYL_UPLOAD_MAX = 60;
export const VINYL_UPLOAD_WINDOW_MS = 15 * 60 * 1000;

export function createUserRateLimiter(
  redis: Redis,
  prefix: string,
  limit: number,
  windowMs: number,
) {
  const options: Partial<Options> = {
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: false,
    store: redisStore(redis, prefix),
    keyGenerator: (req: Request) => req.auth?.userId ?? normalizeIp(req.ip),
    handler: (_req: Request, _res, next) => {
      next(new RateLimitError());
    },
  };
  return rateLimit(options);
}
