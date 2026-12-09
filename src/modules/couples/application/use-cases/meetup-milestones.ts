import { randomUUID } from 'node:crypto';
import { NotFoundError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { withActiveHome } from '@/modules/couples/application/question-flow';
import { presentMilestone, type MilestoneView } from '@/modules/couples/application/views';

export class UpsertMeetup {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: {
    userId: string;
    title: string;
    meetupAt: Date;
    now?: Date;
  }): Promise<{ title: string; meetupAt: string }> {
    const now = input.now ?? new Date();
    await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        await this.dependencies.couples.saveHome(
          { ...home, meetupTitle: input.title, meetupAt: input.meetupAt, updatedAt: now },
          ctx,
        );
      },
    );
    return { title: input.title, meetupAt: input.meetupAt.toISOString() };
  }
}

export class ListMilestones {
  constructor(private readonly dependencies: { couples: CoupleRepository }) {}

  async execute(input: { userId: string }): Promise<MilestoneView[]> {
    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    const rows = await this.dependencies.couples.listMilestones(home.id);
    return rows.map((row) => presentMilestone(row));
  }
}

export class CreateMilestone {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: { userId: string; label: string; now?: Date }): Promise<MilestoneView> {
    const now = input.now ?? new Date();
    const milestone = await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        const created = {
          id: randomUUID(),
          homeId: home.id,
          label: input.label,
          createdAt: now,
        };
        await this.dependencies.couples.insertMilestone(created, ctx);
        return created;
      },
    );
    return presentMilestone(milestone);
  }
}
