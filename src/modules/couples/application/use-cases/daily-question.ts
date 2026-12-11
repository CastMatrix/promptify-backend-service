import { randomUUID } from 'node:crypto';
import { ConflictError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import {
  ensureCurrentQuestion,
  presentQuestion,
  rethrowAnswerConflict,
  withActiveHome,
} from '@/modules/couples/application/question-flow';
import type { QuestionView } from '@/modules/couples/application/views';

export class GetDailyQuestion {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<QuestionView> {
    const now = input.now ?? new Date();
    return withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        if (home.status !== 'linked') {
          throw new ConflictError('A daily question opens when the home is linked');
        }
        const current = await ensureCurrentQuestion(this.dependencies.couples, home, now, ctx);
        return presentQuestion(current.question, current.answers, current.home, input.userId);
      },
    );
  }
}

export class AnswerDailyQuestion {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: { userId: string; answer: string; now?: Date }): Promise<QuestionView> {
    const now = input.now ?? new Date();
    return withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        if (home.status !== 'linked') {
          throw new ConflictError('A daily question opens when the home is linked');
        }
        const current = await ensureCurrentQuestion(this.dependencies.couples, home, now, ctx);
        if (current.answers.some((answer) => answer.userId === input.userId)) {
          throw new ConflictError('You already answered this question');
        }
        const answer = {
          id: randomUUID(),
          questionId: current.question.id,
          userId: input.userId,
          body: input.answer,
          createdAt: now,
        };
        try {
          await this.dependencies.couples.insertAnswer(answer, ctx);
        } catch (error) {
          rethrowAnswerConflict(error);
        }

        if (current.answers.length === 0) {
          await this.dependencies.couples.insertMemory(
            {
              id: randomUUID(),
              homeId: home.id,
              authorId: input.userId,
              kind: 'qa',
              title: `Daily Question #${current.question.number}`,
              note: input.answer,
              strokes: null,
              snapId: null,
              mediaKey: null,
              voiceMediaKey: null,
              voiceDurationMs: null,
              voiceWaveform: null,
              questionId: current.question.id,
              reactionEmoji: null,
              createdAt: now,
              updatedAt: now,
            },
            ctx,
          );
        }

        const answers = [...current.answers, answer];
        let nextHome = current.home;
        let question = current.question;
        if (answers.length >= 2) {
          nextHome = {
            ...nextHome,
            questionStreak: nextHome.questionStreak + 1,
            updatedAt: now,
          };
          await this.dependencies.couples.saveHome(nextHome, ctx);
          await this.dependencies.couples.completeQuestion(question.id, now, ctx);
          question = { ...question, completedAt: now };
        }
        return presentQuestion(question, answers, nextHome, input.userId);
      },
    );
  }
}
