import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import { DomainException } from '@/shared/domain/domain-exception';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { generateInviteCode } from '@/modules/couples/domain/invite-code';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { seatOf } from '@/modules/couples/domain/types';
import { openQuestion } from '@/modules/couples/application/question-flow';
import {
  presentHome,
  type AvatarUrlResolver,
  type HomeView,
  type MemoryView,
} from '@/modules/couples/application/views';

export interface CreatedHome extends HomeView {
  doodles: MemoryView[];
}

export class CreateHome {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
      resolveAvatarUrl?: AvatarUrlResolver;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<CreatedHome> {
    const now = input.now ?? new Date();
    const home = await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.couples.lockUser(input.userId, ctx);
      const existing = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (existing) {
        throw new ConflictError('You already belong to a home');
      }
      return insertUniqueHome(this.dependencies.couples, input.userId, now, ctx);
    });
    const view = await presentHome(
      home,
      input.userId,
      this.dependencies.users,
      now,
      this.dependencies.resolveAvatarUrl,
    );
    return { ...view, doodles: [] };
  }
}

export class JoinHome {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
      resolveAvatarUrl?: AvatarUrlResolver;
    },
  ) {}

  async execute(input: { userId: string; code: string; now?: Date }): Promise<HomeView> {
    const now = input.now ?? new Date();
    const home = await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.couples.lockUser(input.userId, ctx);
      const open = await this.dependencies.couples.findOpenByInviteCode(input.code, ctx, true);
      if (!open) {
        const retired = await this.dependencies.couples.hasUnlinkedInviteCode(input.code, ctx);
        if (retired) {
          throw new ConflictError('Invite code is no longer valid');
        }
        throw new NotFoundError('Invite code not found');
      }
      if (open.creatorId === input.userId) {
        throw new ConflictError('You cannot join your own home');
      }
      const existing = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (existing) {
        throw new ConflictError('You already belong to a home');
      }
      if (open.status === 'linked') {
        throw new ConflictError('Invite code has already been used');
      }

      const linked: HomeRecord = {
        ...open,
        status: 'linked',
        invitedId: input.userId,
        linkedAt: now,
        updatedAt: now,
      };
      await this.dependencies.couples.saveHome(linked, ctx);
      await openQuestion(this.dependencies.couples, linked, 1, now, ctx);
      return linked;
    });
    return presentHome(
      home,
      input.userId,
      this.dependencies.users,
      now,
      this.dependencies.resolveAvatarUrl,
    );
  }
}

export class GetCurrentHome {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      users: UserRepository;
      resolveAvatarUrl?: AvatarUrlResolver;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<HomeView> {
    const now = input.now ?? new Date();
    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return presentHome(
      home,
      input.userId,
      this.dependencies.users,
      now,
      this.dependencies.resolveAvatarUrl,
    );
  }
}

export class UnlinkHome {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<null> {
    const now = input.now ?? new Date();
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      const home = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (!home || !seatOf(home, input.userId)) {
        throw new NotFoundError('Home not found');
      }
      await this.dependencies.couples.saveHome(
        { ...home, status: 'unlinked', updatedAt: now },
        ctx,
      );
    });
    return null;
  }
}

export class TouchPresence {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<HomeView['presence']> {
    const now = input.now ?? new Date();
    const home = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (!current) {
        throw new NotFoundError('Home not found');
      }
      const seat = seatOf(current, input.userId);
      const next: HomeRecord = {
        ...current,
        updatedAt: now,
        creatorLastSeenAt: seat === 'creator' ? now : current.creatorLastSeenAt,
        invitedLastSeenAt: seat === 'invited' ? now : current.invitedLastSeenAt,
      };
      await this.dependencies.couples.saveHome(next, ctx);
      return next;
    });
    const view = await presentHome(home, input.userId, this.dependencies.users, now);
    return view.presence;
  }
}

export class UpdateDistance {
  constructor(
    private readonly dependencies: { unitOfWork: UnitOfWork; couples: CoupleRepository },
  ) {}

  async execute(input: {
    userId: string;
    together: boolean;
    kilometers?: number;
    now?: Date;
  }): Promise<HomeView['distance']> {
    const now = input.now ?? new Date();
    const kilometers = input.together ? 0 : (input.kilometers ?? 0);
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      const home = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (!home) {
        throw new NotFoundError('Home not found');
      }
      await this.dependencies.couples.saveHome(
        { ...home, together: input.together, kilometers, updatedAt: now },
        ctx,
      );
    });
    return { together: input.together, kilometers };
  }
}

export class UpdateMood {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
    },
  ) {}

  async execute(input: {
    userId: string;
    emoji: string;
    label: string;
    note?: string;
    now?: Date;
  }): Promise<HomeView> {
    const now = input.now ?? new Date();
    const note = input.note && input.note.length > 0 ? input.note : null;
    const home = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (!current) {
        throw new NotFoundError('Home not found');
      }
      const seat = seatOf(current, input.userId);
      const mood = { emoji: input.emoji, label: input.label, note };
      const next: HomeRecord = {
        ...current,
        updatedAt: now,
        creatorMood: seat === 'creator' ? mood : current.creatorMood,
        invitedMood: seat === 'invited' ? mood : current.invitedMood,
      };
      await this.dependencies.couples.saveHome(next, ctx);
      const title = note
        ? `${input.emoji} ${input.label} • ${note}`
        : `${input.emoji} ${input.label}`;
      await this.dependencies.couples.insertMemory(
        {
          id: randomUUID(),
          homeId: current.id,
          authorId: input.userId,
          kind: 'mood',
          title,
          note,
          strokes: null,
          snapId: null,
          questionId: null,
          reactionEmoji: null,
          createdAt: now,
          updatedAt: now,
        },
        ctx,
      );
      return next;
    });
    return presentHome(home, input.userId, this.dependencies.users, now);
  }
}

async function insertUniqueHome(
  couples: CoupleRepository,
  userId: string,
  now: Date,
  ctx: Parameters<CoupleRepository['insertHome']>[1],
): Promise<HomeRecord> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const home: HomeRecord = {
      id: randomUUID(),
      status: 'pending',
      inviteCode: generateInviteCode(),
      creatorId: userId,
      invitedId: null,
      linkedAt: null,
      creatorLastSeenAt: null,
      invitedLastSeenAt: null,
      together: false,
      kilometers: 0,
      creatorMood: null,
      invitedMood: null,
      meetupTitle: null,
      meetupAt: null,
      questionStreak: 0,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await couples.insertHome(home, ctx);
      return home;
    } catch (error) {
      if (error instanceof DomainException && error.code === 'INVITE_CODE_TAKEN') {
        continue;
      }
      if (error instanceof DomainException && error.code === 'HOME_ALREADY_EXISTS') {
        throw new ConflictError('You already belong to a home', null, { cause: error });
      }
      throw error;
    }
  }
  throw new ConflictError('Could not allocate an invite code');
}
