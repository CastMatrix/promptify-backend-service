import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  TelepathyPromptRecord,
  TelepathySessionRecord,
} from '@/modules/couples/domain/telepathy';

/** The global seeded prompt bank rounds are dealt from. */
export interface TelepathyPromptRepository {
  listPrompts(ctx?: PersistenceContext): Promise<TelepathyPromptRecord[]>;
}

/** Telepathy storage: the one live session per home. */
export interface TelepathySessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TelepathySessionRecord | null>;
  upsertSession(record: TelepathySessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
