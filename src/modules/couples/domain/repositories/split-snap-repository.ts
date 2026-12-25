import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  SplitSnapMemoryRecord,
  SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';

/** Split-snap storage: the one live round per home. */
export interface SplitSnapSessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<SplitSnapSessionRecord | null>;
  upsertSession(record: SplitSnapSessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}

/** Completed split photographs and each partner's saved vault. */
export interface SplitSnapMemoryRepository {
  create(record: SplitSnapMemoryRecord, ctx?: PersistenceContext): Promise<void>;
  findById(memoryId: string, ctx?: PersistenceContext): Promise<SplitSnapMemoryRecord | null>;
  listByHomeId(homeId: string, ctx?: PersistenceContext): Promise<SplitSnapMemoryRecord[]>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
  vaultedIds(userId: string, homeId: string, ctx?: PersistenceContext): Promise<Set<string>>;
  setVaulted(
    userId: string,
    memoryId: string,
    saved: boolean,
    now: Date,
    ctx?: PersistenceContext,
  ): Promise<void>;
}
