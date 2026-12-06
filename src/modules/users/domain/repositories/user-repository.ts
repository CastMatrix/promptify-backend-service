import type { Paginated } from '@/shared/application/services/pagination';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { User, UserStatus } from '@/modules/users/domain/entities/user';

export interface ListUsersCriteria {
  page: number;
  limit: number;
  sortBy: 'createdAt' | 'updatedAt' | 'name' | 'email';
  sortOrder: 'ASC' | 'DESC';
  search?: string;
  status?: Exclude<UserStatus, 'deleted'>;
}

export interface UserRepository {
  findById(id: string, ctx?: PersistenceContext): Promise<User | null>;
  findByEmail(
    email: string,
    ctx?: PersistenceContext,
    options?: { lock?: boolean },
  ): Promise<User | null>;
  list(criteria: ListUsersCriteria, ctx?: PersistenceContext): Promise<Paginated<User>>;
  save(user: User, ctx?: PersistenceContext): Promise<void>;
}
