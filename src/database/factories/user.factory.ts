import { randomUUID } from 'node:crypto';
import { User } from '@/modules/users/domain/entities/user';

export function buildUser(overrides?: {
  id?: string;
  email?: string;
  name?: string;
  passwordHash?: string;
}): User {
  return User.register({
    id: overrides?.id ?? randomUUID(),
    email: overrides?.email ?? 'user@example.com',
    name: overrides?.name ?? 'Test User',
    passwordHash: overrides?.passwordHash ?? 'stored-hash',
  });
}
