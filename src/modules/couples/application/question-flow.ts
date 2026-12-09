import { randomUUID } from 'node:crypto';
import { ConflictError, InternalServerError, NotFoundError } from '@/shared/errors/app-error';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { DomainException } from '@/shared/domain/domain-exception';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { rollQuestion } from '@/modules/couples/domain/time';
import type { AnswerRecord, HomeRecord, QuestionRecord } from '@/modules/couples/domain/types';
import { partnerIdOf } from '@/modules/couples/domain/types';
import type { QuestionView } from '@/modules/couples/application/views';

export async function withActiveHome<T>(
  unitOfWork: UnitOfWork,
  couples: CoupleRepository,
  userId: string,
  work: (home: HomeRecord, ctx: PersistenceContext) => Promise<T>,
): Promise<T> {
  return unitOfWork.execute(async (ctx) => {
    const home = await couples.findActiveForUser(userId, ctx, true);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return work(home, ctx);
  });
}

export async function ensureCurrentQuestion(
  couples: CoupleRepository,
  home: HomeRecord,
  now: Date,
  ctx: PersistenceContext,
): Promise<{ home: HomeRecord; question: QuestionRecord; answers: AnswerRecord[] }> {
  const latest = await couples.latestQuestion(home.id, ctx, true);
  if (!latest) {
    const question = await openQuestion(couples, home, 1, now, ctx);
    return { home, question, answers: [] };
  }

  const decision = rollQuestion({
    openedAt: latest.openedAt,
    completedAt: latest.completedAt,
    streak: home.questionStreak,
    now,
  });
  if (decision.action === 'keep') {
    const answers = await couples.listAnswers(latest.id, ctx);
    return { home, question: latest, answers };
  }

  let nextHome = home;
  if (decision.streak !== home.questionStreak) {
    nextHome = { ...home, questionStreak: decision.streak, updatedAt: now };
    await couples.saveHome(nextHome, ctx);
  }
  const question = await openQuestion(couples, nextHome, latest.number + 1, now, ctx);
  return { home: nextHome, question, answers: [] };
}

export function presentQuestion(
  question: QuestionRecord,
  answers: AnswerRecord[],
  home: HomeRecord,
  userId: string,
): QuestionView {
  const yours = answers.find((answer) => answer.userId === userId) ?? null;
  const partner = partnerIdOf(home, userId);
  const partnerAnswer = partner
    ? (answers.find((answer) => answer.userId === partner) ?? null)
    : null;
  const locked = yours === null;
  return {
    number: question.number,
    prompt: question.prompt,
    streak: home.questionStreak,
    yourAnswer: yours?.body ?? null,
    partnerAnswer: locked ? null : (partnerAnswer?.body ?? null),
    partnerHasAnswered: partnerAnswer !== null,
    locked,
  };
}

export async function openQuestion(
  couples: CoupleRepository,
  home: HomeRecord,
  number: number,
  now: Date,
  ctx: PersistenceContext,
): Promise<QuestionRecord> {
  const prompts = await couples.listPrompts(ctx);
  if (prompts.length === 0) {
    throw new InternalServerError('Daily prompt catalog is empty');
  }
  const used = new Set(await couples.usedPromptIds(home.id, ctx));
  const unused = prompts.find((prompt) => !used.has(prompt.id));
  const prompt = unused ?? prompts[(number - 1) % prompts.length];
  if (!prompt) {
    throw new InternalServerError('Daily prompt catalog is empty');
  }
  const question: QuestionRecord = {
    id: randomUUID(),
    homeId: home.id,
    number,
    promptId: prompt.id,
    prompt: prompt.body,
    openedAt: now,
    completedAt: null,
  };
  await couples.insertQuestion(question, ctx);
  return question;
}

export function rethrowAnswerConflict(error: unknown): never {
  if (error instanceof DomainException && error.code === 'ANSWER_ALREADY_EXISTS') {
    throw new ConflictError('You already answered this question', null, { cause: error });
  }
  throw error;
}
