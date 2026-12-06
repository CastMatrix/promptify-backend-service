import type { PersistenceContext } from '@/shared/domain/persistence-context';

export interface UnitOfWork {
  execute<T>(work: (ctx: PersistenceContext) => Promise<T>): Promise<T>;
}
