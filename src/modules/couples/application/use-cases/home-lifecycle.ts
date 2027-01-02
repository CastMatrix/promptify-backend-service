import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import { DomainException } from '@/shared/domain/domain-exception';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { notificationText } from '@/shared/i18n/notifications';
import { generateInviteCode } from '@/modules/couples/domain/invite-code';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
import type { DecisionRepository } from '@/modules/couples/domain/repositories/decision-repository';
import type { CapsuleRepository } from '@/modules/couples/domain/repositories/capsule-repository';
import type { WatchPartyRepository } from '@/modules/couples/domain/repositories/watch-party-repository';
import type { TriviaSessionRepository } from '@/modules/couples/domain/repositories/trivia-repository';
import type { TelepathySessionRepository } from '@/modules/couples/domain/repositories/telepathy-repository';
import type { ScratchSessionRepository } from '@/modules/couples/domain/repositories/scratch-repository';
import type {
  SplitSnapMemoryRepository,
  SplitSnapSessionRepository,
} from '@/modules/couples/domain/repositories/split-snap-repository';
import type { CoDrawSessionRepository } from '@/modules/couples/domain/repositories/codraw-repository';
import type { WishlistRepository } from '@/modules/couples/domain/repositories/wishlist-repository';
import type { MemoryMapRepository } from '@/modules/couples/domain/repositories/memory-map-repository';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { partnerIdOf, seatOf } from '@/modules/couples/domain/types';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';
import type { HomeCleanupJobData } from '@/jobs/process-home-cleanup';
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

export const HOME_UNLINKED_EVENT = 'home:unlinked';

export interface HomeCleanupEnqueuer {
  enqueueCleanup(data: HomeCleanupJobData): Promise<void>;
}

/**
 * Dissolves the caller's home immediately and unilaterally — either member
 * can end the link at any time, with no waiting period. The status flip
 * and the location/battery purge commit together, so sharing stops the instant
 * this returns; the heavier purge (media, records, memories, questions)
 * runs in the background cleanup job. Both phones are told live over
 * their sockets, and a partner who is offline gets a push instead.
 */
export class UnlinkHome {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      locations: LocationRepository;
      batteries: BatteryRepository;
      decisions: DecisionRepository;
      watchParties: WatchPartyRepository;
      triviaSessions: TriviaSessionRepository;
      telepathySessions: TelepathySessionRepository;
      scratchSessions: ScratchSessionRepository;
      splitSnapSessions: SplitSnapSessionRepository;
      splitSnapMemories: SplitSnapMemoryRepository;
      coDrawSessions: CoDrawSessionRepository;
      wishes: WishlistRepository;
      memoryMaps: MemoryMapRepository;
      capsules: CapsuleRepository;
      moments: MomentRepository;
      occasions: CustomOccasionRepository;
      users: UserRepository;
      publisher: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
      cleanupQueue: HomeCleanupEnqueuer;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<null> {
    const now = input.now ?? new Date();
    const dissolved = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const home = await this.dependencies.couples.findActiveForUser(input.userId, ctx, true);
      if (!home || !seatOf(home, input.userId)) {
        throw new NotFoundError('Home not found');
      }
      const partnerId = partnerIdOf(home, input.userId);
      await this.dependencies.couples.saveHome(
        { ...home, status: 'unlinked', updatedAt: now },
        ctx,
      );
      // Precise locations and battery check-ins must not outlive the link,
      // even briefly.
      await this.dependencies.locations.deleteByHomeId(home.id, ctx);
      await this.dependencies.batteries.deleteByHomeId(home.id, ctx);
      await this.dependencies.decisions.deleteIdeasByHomeId(home.id, ctx);
      await this.dependencies.decisions.deleteStateByHomeId(home.id, ctx);
      await this.dependencies.decisions.deleteSpinEventsByHomeId(home.id, ctx);
      await this.dependencies.watchParties.deleteByHomeId(home.id, ctx);
      await this.dependencies.triviaSessions.deleteByHomeId(home.id, ctx);
      await this.dependencies.telepathySessions.deleteByHomeId(home.id, ctx);
      await this.dependencies.scratchSessions.deleteByHomeId(home.id, ctx);
      await this.dependencies.splitSnapSessions.deleteByHomeId(home.id, ctx);
      await this.dependencies.splitSnapMemories.deleteByHomeId(home.id, ctx);
      await this.dependencies.coDrawSessions.deleteByHomeId(home.id, ctx);
      await this.dependencies.wishes.deleteByHomeId(home.id, ctx);
      await this.dependencies.memoryMaps.deleteByHomeId(home.id, ctx);
      await this.dependencies.capsules.deleteByHomeId(home.id, ctx);
      await this.dependencies.moments.deleteByHomeId(home.id, ctx);
      await this.dependencies.occasions.deleteByHomeId(home.id, ctx);
      return { homeId: home.id, partnerId };
    });

    await this.dependencies.cleanupQueue.enqueueCleanup({
      homeId: dissolved.homeId,
      requestedBy: input.userId,
      requestedAt: now.toISOString(),
    });

    const payload = {
      homeId: dissolved.homeId,
      byUserId: input.userId,
      unlinkedAt: now.toISOString(),
    };
    this.dependencies.publisher.toUser(input.userId, HOME_UNLINKED_EVENT, payload);
    if (dissolved.partnerId) {
      this.dependencies.publisher.toUser(dissolved.partnerId, HOME_UNLINKED_EVENT, payload);
      const partnerOnline = await this.dependencies.presence.isOnline(dissolved.partnerId);
      if (!partnerOnline) {
        const partner = await this.dependencies.users.findById(dissolved.partnerId);
        const locale = partner?.locale;
        await this.dependencies.notifier.notify(dissolved.partnerId, {
          title: notificationText(locale, 'home.unlinkedTitle'),
          body: notificationText(locale, 'home.unlinkedBody'),
          data: { route: 'OnboardingInvite' },
        });
      }
    }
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

export const MOOD_UPDATED_EVENT = 'mood:updated';

/** Server mood labels -> notification translation keys. */
const MOOD_LABEL_KEYS: Record<string, string> = {
  'Miss u': 'missU',
  Busy: 'busy',
  Sleepy: 'sleepy',
  Eating: 'eating',
};

export class UpdateMood {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
      publisher: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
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
          mediaKey: null,
          voiceMediaKey: null,
          voiceDurationMs: null,
          voiceWaveform: null,
          questionId: null,
          reactionEmoji: null,
          createdAt: now,
          updatedAt: now,
        },
        ctx,
      );
      return next;
    });
    const partnerId = partnerIdOf(home, input.userId);
    if (partnerId && home.status === 'linked') {
      const mood = { emoji: input.emoji, label: input.label, note };
      if (await this.dependencies.presence.isOnline(partnerId)) {
        this.dependencies.publisher.toUser(partnerId, MOOD_UPDATED_EVENT, {
          fromUserId: input.userId,
          mood,
        });
      } else {
        const sender = await this.dependencies.users.findById(input.userId);
        const partner = await this.dependencies.users.findById(partnerId);
        const locale = partner?.locale;
        const senderName = sender?.displayName ?? notificationText(locale, 'fallback.partnerName');
        const labelKey = MOOD_LABEL_KEYS[input.label] ?? 'missU';
        await this.dependencies.notifier.notify(partnerId, {
          title: notificationText(locale, 'mood.updated.title', { name: senderName }),
          body: notificationText(locale, 'mood.updated.body', {
            emoji: input.emoji,
            label: notificationText(locale, `mood.label.${labelKey}`),
          }),
          data: { route: 'Today' },
        });
      }
    }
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
