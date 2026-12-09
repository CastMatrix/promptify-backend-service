import type { Redis } from 'ioredis';
import type { OAuthStateStore } from '@/modules/spotify/application/spotify-gateway';

/**
 * Key spotify:oauth:{state} holds the Promptify user id.
 * GETDEL reads and deletes in one command, so a replayed callback cannot
 * link the account a second time. The key expires after 10 minutes.
 */
export class RedisOAuthStateStore implements OAuthStateStore {
  constructor(private readonly redis: Redis) {}

  async save(state: string, userId: string, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.key(state), userId, 'EX', ttlSeconds);
  }

  async consume(state: string): Promise<string | null> {
    const value = await this.redis.call('GETDEL', this.key(state));
    return typeof value === 'string' ? value : null;
  }

  private key(state: string): string {
    return `spotify:oauth:${state}`;
  }
}
