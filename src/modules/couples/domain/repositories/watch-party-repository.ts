import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { WatchPartyStateRecord } from '@/modules/couples/domain/watch-party';

/** Watch-party storage: the one shared countdown session per home. */
export interface WatchPartyRepository {
  findStateByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<WatchPartyStateRecord | null>;
  upsertState(record: WatchPartyStateRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
