import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  DecisionIdeaRecord,
  DecisionStateRecord,
} from '@/modules/couples/domain/decision';

/** Decision roulette storage: secret ideas plus the one shared ask/spin state per home. */
export interface DecisionRepository {
  insertIdea(record: DecisionIdeaRecord, ctx?: PersistenceContext): Promise<void>;
  listIdeasByHomeId(homeId: string, ctx?: PersistenceContext): Promise<DecisionIdeaRecord[]>;
  findIdeaById(id: string, ctx?: PersistenceContext): Promise<DecisionIdeaRecord | null>;
  deleteIdeaById(id: string, ctx?: PersistenceContext): Promise<void>;
  markIdeaRevealed(id: string, at: Date, ctx?: PersistenceContext): Promise<void>;
  deleteIdeasByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
  findStateByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<DecisionStateRecord | null>;
  upsertState(record: DecisionStateRecord, ctx?: PersistenceContext): Promise<void>;
  deleteStateByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
