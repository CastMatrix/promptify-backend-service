import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { UserLocationRecord } from '@/modules/couples/domain/location';

/** Latest-fix storage for shared locations. One row per user; upsert replaces it wholesale. */
export interface LocationRepository {
  findByUserId(userId: string, ctx?: PersistenceContext): Promise<UserLocationRecord | null>;
  findByHomeId(homeId: string, ctx?: PersistenceContext): Promise<UserLocationRecord[]>;
  upsert(record: UserLocationRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByUserId(userId: string, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
