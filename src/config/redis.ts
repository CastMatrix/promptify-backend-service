import { Redis, type RedisOptions } from 'ioredis';
import type { AppConfig } from '@/config/env';

export function redisOptionsFromUrl(redisUrl: string, overrides: RedisOptions = {}): RedisOptions {
  const parsed = new URL(redisUrl);
  const database = parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : undefined;
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: database !== undefined && !Number.isNaN(database) ? database : 0,
    tls: parsed.protocol === 'rediss:' ? {} : undefined,
    ...overrides,
  };
}

export function createRedisClient(config: AppConfig): Redis {
  return new Redis(config.redisUrl, {
    maxRetriesPerRequest: 2,
    connectTimeout: 5_000,
    enableReadyCheck: true,
    lazyConnect: false,
  });
}

/** BullMQ requires maxRetriesPerRequest to be null so blocking commands are not aborted. */
export function createBullRedis(config: AppConfig): Redis {
  return new Redis(config.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: 5_000,
  });
}
