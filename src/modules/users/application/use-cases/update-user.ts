import { AuthorizationError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import { PERMISSIONS } from '@/shared/constants/auth';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { toUserDto, type UserDto } from '@/modules/users/application/dto/user.dto';

/** Avatar uploads arrive through the vinyl upload tickets as `avatar-photo` media. */
const AVATAR_KEY_PATTERN = /^vinyl\/[0-9a-f-]{36}\/avatar-photo\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;
const AVATAR_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;
const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
const AVATAR_URL_TTL_SECONDS = 3600;

export interface UpdateUserDependencies {
  users: UserRepository;
  storage?: ObjectStorage | null;
  urlTtlSeconds?: number;
}

export class UpdateUser {
  private readonly dependencies: UpdateUserDependencies;

  constructor(dependencies: UpdateUserDependencies) {
    this.dependencies = dependencies;
  }

  async execute(input: {
    actorId: string;
    permissions: ReadonlySet<string>;
    userId: string;
    name?: string;
    /** Language preference (a supported locale code); undefined leaves it unchanged. */
    locale?: string;
    /** Undefined leaves the photo unchanged; null removes it. */
    avatarKey?: string | null;
  }): Promise<UserDto> {
    const isSelf = input.actorId === input.userId;
    if (!isSelf && !input.permissions.has(PERMISSIONS.USERS_UPDATE)) {
      throw new AuthorizationError();
    }
    const user = await this.dependencies.users.findById(input.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    if (input.name !== undefined) {
      user.rename(input.name);
    }
    if (input.locale !== undefined) {
      user.setLocale(input.locale);
    }

    const previousKey = user.avatarKey;
    if (input.avatarKey !== undefined) {
      await this.applyAvatar(input.avatarKey, user);
    }
    await this.dependencies.users.save(user);

    if (
      input.avatarKey !== undefined &&
      previousKey &&
      previousKey !== user.avatarKey &&
      this.dependencies.storage
    ) {
      await this.dependencies.storage.delete([previousKey]).catch(() => undefined);
    }
    return toUserDto(user, user.roles, await this.avatarUrl(user.avatarKey));
  }

  private async applyAvatar(
    avatarKey: string | null,
    user: { setAvatar(key: string | null): void },
  ): Promise<void> {
    if (avatarKey === null) {
      user.setAvatar(null);
      return;
    }
    const key = avatarKey.trim();
    if (!AVATAR_KEY_PATTERN.test(key)) {
      throw new ValidationError('That photo link is not valid', [
        { path: 'body.avatarKey', message: 'Upload a profile photo first, then set it here' },
      ]);
    }
    const storage = this.dependencies.storage;
    if (!storage) {
      throw new ValidationError('Photo uploads are unavailable right now', [
        { path: 'body.avatarKey', message: 'Try again shortly' },
      ]);
    }
    const object = await storage.stat(key);
    if (!object) {
      throw new ValidationError('That photo upload was not found', [
        { path: 'body.avatarKey', message: 'Upload the photo again, then set it here' },
      ]);
    }
    const contentType = object.contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
    if (
      object.sizeBytes > MAX_AVATAR_BYTES ||
      !(AVATAR_CONTENT_TYPES as readonly string[]).includes(contentType)
    ) {
      throw new ValidationError('That photo is not supported', [
        { path: 'body.avatarKey', message: 'Use a JPEG, PNG, WebP, or HEIC photo up to 8 MB' },
      ]);
    }
    user.setAvatar(key);
  }

  private async avatarUrl(key: string | null): Promise<string | null> {
    const storage = this.dependencies.storage;
    if (!key || !storage) {
      return null;
    }
    try {
      return await storage.createDownloadUrl(
        key,
        this.dependencies.urlTtlSeconds ?? AVATAR_URL_TTL_SECONDS,
      );
    } catch {
      return null;
    }
  }
}
