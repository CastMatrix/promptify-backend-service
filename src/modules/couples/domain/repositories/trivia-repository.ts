import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  TriviaQuestionRecord,
  TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';

/** The global seeded question bank, plus private questions a couple wrote. */
export interface TriviaQuestionRepository {
  listQuestions(ctx?: PersistenceContext): Promise<TriviaQuestionRecord[]>;
  listCustomQuestions(homeId: string, ctx?: PersistenceContext): Promise<TriviaQuestionRecord[]>;
  addCustomQuestion(
    input: {
      homeId: string;
      prompt: string;
      guessPrompt: string;
      options: string[];
      category: string;
      revealNote: string;
    },
    ctx?: PersistenceContext,
  ): Promise<TriviaQuestionRecord>;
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
