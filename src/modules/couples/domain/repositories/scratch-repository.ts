import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  ScratchSessionRecord,
  ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';

/** The global seeded surprise bank cards are dealt from. */
export interface ScratchSurpriseRepository {
  listSurprises(ctx?: PersistenceContext): Promise<ScratchSurpriseRecord[]>;
}

/** Scratch-off storage: the one live card per home. */
export interface ScratchSessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<ScratchSessionRecord | null>;
  upsertSession(record: ScratchSessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
