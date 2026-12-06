import type { PersistenceContext } from '@/shared/domain/persistence-context';

export interface SessionTerminator {
  revokeAllForUser(
    userId: string,
    reason: string,
    now: Date,
    ctx: PersistenceContext,
  ): Promise<void>;
}
