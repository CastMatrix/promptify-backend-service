import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { BatteryRecord } from '@/modules/couples/domain/battery';

/** Latest battery check-in storage. One row per user; upsert replaces it wholesale. */
export interface BatteryRepository {
  findByUserId(userId: string, ctx?: PersistenceContext): Promise<BatteryRecord | null>;
  findByHomeId(homeId: string, ctx?: PersistenceContext): Promise<BatteryRecord[]>;
  upsert(record: BatteryRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByUserId(userId: string, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
