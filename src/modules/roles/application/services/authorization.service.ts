import { z } from 'zod';
import type { Logger } from 'pino';
import type { CacheStore } from '@/shared/application/interfaces/cache-store';
import type {
  RoleRepository,
  AccessProfile,
} from '@/modules/roles/domain/repositories/role-repository';

const profileSchema = z.object({
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});

export class AuthorizationService {
  constructor(
    private readonly dependencies: {
      roles: RoleRepository;
      cache: CacheStore;
      ttlSeconds: number;
      logger: Logger;
    },
  ) {}

  async getAccessProfile(userId: string): Promise<AccessProfile> {
    const key = this.key(userId);
    if (this.dependencies.ttlSeconds > 0) {
      try {
        const cached = await this.dependencies.cache.get(key);
        if (cached) {
          const parsed = profileSchema.safeParse(JSON.parse(cached));
          if (parsed.success) {
            return parsed.data;
          }
        }
      } catch (error) {
        this.dependencies.logger.warn({ err: error, userId }, 'permission cache read failed');
      }
    }

    const profile = await this.dependencies.roles.getAccessProfile(userId);
    if (this.dependencies.ttlSeconds > 0) {
      try {
        await this.dependencies.cache.set(
          key,
          JSON.stringify(profile),
          this.dependencies.ttlSeconds,
        );
      } catch (error) {
        this.dependencies.logger.warn({ err: error, userId }, 'permission cache write failed');
      }
    }
    return profile;
  }

  async invalidate(userId: string): Promise<void> {
    try {
      await this.dependencies.cache.delete(this.key(userId));
    } catch (error) {
      this.dependencies.logger.warn({ err: error, userId }, 'permission cache delete failed');
    }
  }

  private key(userId: string): string {
    return `auth:permissions:${userId}`;
  }
}
