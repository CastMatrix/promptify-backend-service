import { User, type UserStatus } from '@/modules/users/domain/entities/user';
import type { UserModel } from '@/modules/users/infrastructure/persistence/models/user.model';
import { DomainException } from '@/shared/domain/domain-exception';

function statusFrom(value: string): UserStatus {
  if (value === 'active' || value === 'suspended' || value === 'deleted') {
    return value;
  }
  throw new DomainException('INVALID_STATUS', 'User status is invalid');
}

export const UserMapper = {
  toDomain(row: UserModel, roleNames: string[]): User {
    return User.reconstitute({
      id: row.id,
      email: row.email,
      name: row.name,
      locale: row.locale,
      avatarKey: row.avatarKey,
      passwordHash: row.passwordHash,
      status: statusFrom(row.status),
      roleNames,
      lastLoginAt: row.lastLoginAt,
      deletedAt: row.deletedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },
};
