import type { User } from '@/modules/users/domain/entities/user';

export interface UserDto {
  id: string;
  email: string;
  name: string;
  /** Language preference: 'en' | 'ta' | 'hi'. */
  locale: string;
  /** Signed photo URL when the caller resolved one, otherwise null. */
  avatarUrl: string | null;
  status: string;
  roles: string[];
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CurrentUserDto extends UserDto {
  permissions: string[];
}

export function toUserDto(
  user: User,
  roles: readonly string[],
  avatarUrl: string | null = null,
): UserDto {
  return {
    id: user.id,
    email: user.emailAddress,
    name: user.displayName,
    locale: user.locale,
    avatarUrl,
    status: user.accountStatus,
    roles: [...roles],
    lastLoginAt: user.lastLogin ? user.lastLogin.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function toCurrentUserDto(
  user: User,
  profile: { roles: string[]; permissions: string[] },
): CurrentUserDto {
  return {
    ...toUserDto(user, profile.roles),
    permissions: [...profile.permissions],
  };
}
