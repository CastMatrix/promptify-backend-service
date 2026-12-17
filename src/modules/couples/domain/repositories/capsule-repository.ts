import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { TimeCapsuleRecord } from '@/modules/couples/domain/capsule';

/** Time capsule storage: sealed letters/photos per home, ordered by unlock time. */
export interface CapsuleRepository {
  insert(
    record: TimeCapsuleRecord,
    ctx?: PersistenceContext,
  ): Promise<void>;
  listByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TimeCapsuleRecord[]>;
  findById(
    id: string,
    ctx?: PersistenceContext,
  ): Promise<TimeCapsuleRecord | null>;
  markOpened(
    id: string,
    at: Date,
    ctx?: PersistenceContext,
  ): Promise<void>;
  deleteById(id: string, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
