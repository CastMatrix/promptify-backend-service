import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { MemoryKind } from '@/modules/couples/domain/types';
import type {
  AnswerRecord,
  HomeRecord,
  MemoryRecord,
  MilestoneRecord,
  PromptRecord,
  QuestionRecord,
} from '@/modules/couples/domain/types';

export interface MemoryListQuery {
  homeId: string;
  kind?: MemoryKind;
  page: number;
  limit: number;
}

export interface CoupleRepository {
  findActiveForUser(
    userId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<HomeRecord | null>;
  lockUser(userId: string, ctx: PersistenceContext): Promise<void>;
  insertHome(home: HomeRecord, ctx?: PersistenceContext): Promise<void>;
  saveHome(home: HomeRecord, ctx?: PersistenceContext): Promise<void>;
  findOpenByInviteCode(
    code: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<HomeRecord | null>;
  hasUnlinkedInviteCode(code: string, ctx?: PersistenceContext): Promise<boolean>;
  findHomeById(homeId: string, ctx?: PersistenceContext): Promise<HomeRecord | null>;
  insertMemory(memory: MemoryRecord, ctx?: PersistenceContext): Promise<void>;
  findMemory(
    homeId: string,
    memoryId: string,
    ctx?: PersistenceContext,
  ): Promise<MemoryRecord | null>;
  saveMemory(memory: MemoryRecord, ctx?: PersistenceContext): Promise<void>;
  listMemories(
    query: MemoryListQuery,
    ctx?: PersistenceContext,
  ): Promise<{ items: MemoryRecord[]; total: number }>;
  answeredQuestionIds(
    userId: string,
    questionIds: string[],
    ctx?: PersistenceContext,
  ): Promise<string[]>;
  listPrompts(ctx?: PersistenceContext): Promise<PromptRecord[]>;
  usedPromptIds(homeId: string, ctx?: PersistenceContext): Promise<number[]>;
  latestQuestion(
    homeId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<QuestionRecord | null>;
  insertQuestion(question: QuestionRecord, ctx?: PersistenceContext): Promise<void>;
  listAnswers(questionId: string, ctx?: PersistenceContext): Promise<AnswerRecord[]>;
  insertAnswer(answer: AnswerRecord, ctx?: PersistenceContext): Promise<void>;
  completeQuestion(questionId: string, completedAt: Date, ctx?: PersistenceContext): Promise<void>;
  listMilestones(homeId: string, ctx?: PersistenceContext): Promise<MilestoneRecord[]>;
  insertMilestone(milestone: MilestoneRecord, ctx?: PersistenceContext): Promise<void>;
  deleteMemoriesByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
  deleteQuestionsByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
  deleteMilestonesByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
