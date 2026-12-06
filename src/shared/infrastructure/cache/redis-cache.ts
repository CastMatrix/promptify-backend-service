import type { Redis } from 'ioredis';
import type { CacheStore } from '@/shared/application/interfaces/cache-store';

export class RedisCache implements CacheStore {
  constructor(
    private readonly redis: Redis,
    private readonly keyPrefix = 'cache:',
  ) {}

  async get(key: string): Promise<string | null> {
    return this.redis.get(this.prefixed(key));
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (ttlSeconds > 0) {
      await this.redis.set(this.prefixed(key), value, 'EX', ttlSeconds);
      return;
    }
    await this.redis.set(this.prefixed(key), value);
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(this.prefixed(key));
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    const match = `${this.prefixed(prefix)}*`;
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', match, 'COUNT', 100);
      cursor = next;
      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } while (cursor !== '0');
  }

  private prefixed(key: string): string {
    return `${this.keyPrefix}${key}`;
  }
}
