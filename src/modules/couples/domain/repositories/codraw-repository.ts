import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { CoDrawSessionRecord } from '@/modules/couples/domain/codraw';

/** Co-draw storage: the one shared canvas per home. */
export interface CoDrawSessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<CoDrawSessionRecord | null>;
  upsertSession(record: CoDrawSessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
