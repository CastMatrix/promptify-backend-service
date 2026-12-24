import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { SplitSnapSessionRecord } from '@/modules/couples/domain/split-snap';

/** Split-snap storage: the one live window per home. */
export interface SplitSnapSessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SplitSnapSessionRecord | null>;
  upsertSession(record: SplitSnapSessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
