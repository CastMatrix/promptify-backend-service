import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import Redis from 'ioredis';

let redisProcess: ChildProcess | undefined;

export function stopSpawnedRedis(): void {
  redisProcess?.kill();
  redisProcess = undefined;
}

async function postgresIsReachable(connectionString: string): Promise<boolean> {
  const client = new Client({ connectionString, connectionTimeoutMillis: 1_000 });
  try {
    await client.connect();
    await client.query('SELECT 1');
    await client.end();
    return true;
  } catch {
    try {
      await client.end();
    } catch {
      // The client never connected.
    }
    return false;
  }
}

async function redisIsReachable(url: string): Promise<boolean> {
  const redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 1_000,
    enableOfflineQueue: false,
  });
  try {
    await redis.connect();
    const pong = await redis.ping();
    return pong === 'PONG';
  } catch {
    return false;
  } finally {
    redis.disconnect();
  }
}

async function ensurePostgres(connectionString: string): Promise<void> {
  if (await postgresIsReachable(connectionString)) {
    return;
  }

  const log = fs.openSync(path.resolve('.test-postgres.log'), 'a');
  const child = spawn(process.execPath, [path.resolve('scripts/start-test-postgres.mjs')], {
    env: process.env,
    detached: true,
    stdio: ['ignore', log, log],
    windowsHide: true,
  });
  child.unref();

  const started = Date.now();
  while (Date.now() - started < 180_000) {
    if (await postgresIsReachable(connectionString)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('PostgreSQL did not become reachable for the test database');
}

function resolveRedisServer(): string | null {
  const root = path.resolve('.redis');
  if (!fs.existsSync(root)) {
    return null;
  }
  const pending = [root];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) {
      break;
    }
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.name === 'redis-server.exe') {
        return fullPath;
      }
    }
  }
  return null;
}

async function ensureRedis(url: string): Promise<void> {
  if (await redisIsReachable(url)) {
    return;
  }

  const parsed = new URL(url);
  const port = parsed.port || '6379';
  const binary = resolveRedisServer();
  if (!binary) {
    throw new Error(
      'Redis is not running and .redis/redis-server.exe was not found. Start Redis or use the CI service container.',
    );
  }

  redisProcess = spawn(
    binary,
    [
      '--bind',
      '127.0.0.1',
      '--port',
      port,
      '--save',
      '',
      '--appendonly',
      'no',
      '--protected-mode',
      'no',
    ],
    {
      cwd: path.dirname(binary),
      stdio: 'ignore',
      windowsHide: true,
    },
  );

  const started = Date.now();
  while (Date.now() - started < 10_000) {
    if (await redisIsReachable(url)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Redis did not become reachable at ${parsed.host}`);
}

export async function ensureTestServices(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  const redisUrl = process.env.REDIS_URL;
  if (!databaseUrl || !redisUrl) {
    throw new Error('DATABASE_URL and REDIS_URL must be set before starting tests');
  }
  await ensurePostgres(databaseUrl);
  await ensureRedis(redisUrl);
}
