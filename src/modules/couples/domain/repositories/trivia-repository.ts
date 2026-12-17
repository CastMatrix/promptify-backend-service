import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  TriviaQuestionRecord,
  TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';

/** The global seeded question bank rounds are dealt from. */
export interface TriviaQuestionRepository {
  listQuestions(ctx?: PersistenceContext): Promise<TriviaQuestionRecord[]>;
}

/** Trivia storage: the one live session per home. */
export interface TriviaSessionRepository {
  findSessionByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<TriviaSessionRecord | null>;
  upsertSession(record: TriviaSessionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
