import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { toPaginationMeta, type Paginated } from '@/shared/application/services/pagination';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { snapPreset } from '@/modules/couples/domain/catalog';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { DoodleStroke, MemoryKind, MemoryRecord } from '@/modules/couples/domain/types';
import { partnerIdOf } from '@/modules/couples/domain/types';
import { withActiveHome } from '@/modules/couples/application/question-flow';
import { presentMemory, type MemoryView } from '@/modules/couples/application/views';

export class ListMemories {
  constructor(private readonly dependencies: { couples: CoupleRepository }) {}

  async execute(input: {
    userId: string;
    kind?: MemoryKind;
    page: number;
    limit: number;
  }): Promise<Paginated<MemoryView>> {
    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    const page = await this.dependencies.couples.listMemories({
      homeId: home.id,
      ...(input.kind ? { kind: input.kind } : {}),
      page: input.page,
      limit: input.limit,
    });
    const questionIds = page.items.flatMap((memory) =>
      memory.questionId ? [memory.questionId] : [],
    );
    const revealed = new Set(
      await this.dependencies.couples.answeredQuestionIds(input.userId, questionIds),
    );
    return {
      items: page.items.map((memory) => presentMemory(memory, input.userId, revealed)),
      pagination: toPaginationMeta(input.page, input.limit, page.total),
    };
  }
}

export class CreateMemory {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
    },
  ) {}

  async execute(
    input: {
      userId: string;
      now?: Date;
    } & (
      | { kind: 'doodle'; strokes: DoodleStroke[]; note?: string }
      | { kind: 'snap'; snapId: string; note?: string }
    ),
  ): Promise<MemoryView> {
    const now = input.now ?? new Date();
    const memory = await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        const note = input.note && input.note.length > 0 ? input.note : null;
        const draft = this.build(input, home.id, note, now);
        if (input.kind === 'doodle') {
          const otherId = partnerIdOf(home, input.userId);
          if (home.status === 'linked' && otherId) {
            const partner = await this.dependencies.users.findById(otherId);
            draft.title = partner ? `Doodle for ${partner.displayName}` : 'Doodle';
          }
        }
        await this.dependencies.couples.insertMemory(draft, ctx);
        return draft;
      },
    );
    return presentMemory(memory, input.userId, new Set());
  }

  private build(
    input: { userId: string } & (
      { kind: 'doodle'; strokes: DoodleStroke[] } | { kind: 'snap'; snapId: string }
    ),
    homeId: string,
    note: string | null,
    now: Date,
  ): MemoryRecord {
    const base = {
      id: randomUUID(),
      homeId,
      authorId: input.userId,
      note,
      questionId: null,
      reactionEmoji: null,
      createdAt: now,
      updatedAt: now,
    };
    if (input.kind === 'doodle') {
      return {
        ...base,
        kind: 'doodle',
        title: 'Doodle',
        strokes: input.strokes.map((stroke) => ({
          ...stroke,
          color: stroke.color.toUpperCase(),
        })),
        snapId: null,
      };
    }
    const preset = snapPreset(input.snapId);
    if (!preset) {
      throw new ValidationError('Snap preset is not supported');
    }
    return {
      ...base,
      kind: 'snap',
      title: preset.label,
      strokes: null,
      snapId: preset.id,
    };
  }
}

export class ReactToMemory {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: {
    userId: string;
    memoryId: string;
    emoji: string;
    now?: Date;
  }): Promise<MemoryView> {
    const now = input.now ?? new Date();
    const memory = await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        const current = await this.dependencies.couples.findMemory(home.id, input.memoryId, ctx);
        if (!current) {
          throw new NotFoundError('Memory not found');
        }
        if (current.authorId === input.userId) {
          throw new ConflictError('You cannot react to your own memory');
        }
        const next: MemoryRecord = { ...current, reactionEmoji: input.emoji, updatedAt: now };
        await this.dependencies.couples.saveMemory(next, ctx);
        return next;
      },
    );
    const revealed =
      memory.questionId === null
        ? new Set<string>()
        : new Set(
            await this.dependencies.couples.answeredQuestionIds(input.userId, [memory.questionId]),
          );
    return presentMemory(memory, input.userId, revealed);
  }
}
