import { randomUUID } from 'node:crypto';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { CapsuleRepository } from '@/modules/couples/domain/repositories/capsule-repository';
import {
  assertValidCapsule,
  type CapsuleMediaType,
} from '@/modules/couples/domain/capsule';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const CAPSULE_UPDATE_EVENT = 'partner:capsule:update';

/** One capsule as a specific member may see it. Content stays null while sealed for them. */
export interface CapsuleViewItem {
  id: string;
  title: string;
  mediaType: CapsuleMediaType;
  mine: boolean;
  unlockAt: string;
  unlocked: boolean;
  openedAt: string | null;
  createdAt: string;
  body: string | null;
  mediaUrl: string | null;
}

/** Viewer-relative capsule list: the same home, seen from each phone. */
export interface CapsulesView {
  capsules: CapsuleViewItem[];
}

type MediaUrlResolver = (key: string) => Promise<string | null>;

/** Builds the viewer-relative capsule views for a home. */
export class CapsuleViews {
  constructor(
    private readonly dependencies: {
      capsules: CapsuleRepository;
      couples: CoupleRepository;
      resolveMediaUrl?: MediaUrlResolver;
      clock?: () => Date;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, at?: Date): Promise<CapsulesView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, at);
    return views.get(userId) ?? { capsules: [] };
  }

  async viewsForHome(
    home: HomeRecord,
    at?: Date,
  ): Promise<Map<string, CapsulesView>> {
    const { capsules, resolveMediaUrl } = this.dependencies;
    const now = at ?? this.dependencies.clock?.() ?? new Date();
    const records = await capsules.listByHomeId(home.id);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = await Promise.all(
      members.map(async (memberId): Promise<readonly [string, CapsulesView]> => {
        const items = await Promise.all(
          records.map(async (record) => {
            const mine = record.authorUserId === memberId;
            const unlocked = record.unlockAt.getTime() <= now.getTime();
            const readable = unlocked || mine;
            return {
              id: record.id,
              title: record.title,
              mediaType: record.mediaType,
              mine,
              unlockAt: record.unlockAt.toISOString(),
              unlocked,
              openedAt: record.openedAt?.toISOString() ?? null,
              createdAt: record.createdAt.toISOString(),
              body: readable ? record.body : null,
              mediaUrl:
                readable && record.mediaKey && resolveMediaUrl
                  ? await resolveMediaUrl(record.mediaKey)
                  : null,
            };
          }),
        );
        return [memberId, { capsules: items }] as const;
      }),
    );
    return new Map(entries);
  }
}

async function broadcastViews(
  views: CapsuleViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  at?: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, at);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, CAPSULE_UPDATE_EVENT, view);
  }
}

interface MutationDeps {
  capsules: CapsuleRepository;
  views: CapsuleViews;
  publisher: RealtimePublisher;
}

/** Seals a new capsule for a future date and syncs both phones. */
export class CreateCapsule {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    title: string;
    body?: string;
    mediaType: CapsuleMediaType;
    mediaKey?: string;
    unlockAt: string | Date;
    now?: Date;
  }): Promise<CapsulesView> {
    const { capsules, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const normalized = assertValidCapsule(input, now);
    await capsules.insert({
      id: randomUUID(),
      homeId: home.id,
      authorUserId: input.userId,
      title: normalized.title,
      body: normalized.body,
      mediaKey: normalized.mediaKey,
      mediaType: normalized.mediaType,
      unlockAt: normalized.unlockAt,
      openedAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Reads the caller's viewer-relative capsule list. */
export class GetCapsules {
  constructor(private readonly dependencies: { views: CapsuleViews }) {}

  async execute(input: { userId: string }): Promise<CapsulesView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}

/**
 * Opens a capsule: the author may preview their own at any time, while the
 * other member must wait for the unlock moment. The first post-unlock open
 * stamps `openedAt` and syncs both phones.
 */
export class OpenCapsule {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    capsuleId: string;
    now?: Date;
  }): Promise<CapsulesView> {
    const { capsules, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record = await capsules.findById(input.capsuleId);
    if (!record || record.homeId !== home.id) {
      throw new NotFoundError('Capsule not found');
    }
    const now = input.now ?? new Date();
    const unlocked = record.unlockAt.getTime() <= now.getTime();
    if (!unlocked && record.authorUserId !== input.userId) {
      throw new ConflictError('Capsule is still sealed');
    }
    let stamped = false;
    if (unlocked && !record.openedAt) {
      await capsules.markOpened(record.id, now);
      stamped = true;
    }
    if (stamped) {
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}

/** Deletes one of the caller's own capsules. Other members' capsules look nonexistent. */
export class DeleteCapsule {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    capsuleId: string;
    now?: Date;
  }): Promise<CapsulesView> {
    const { capsules, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record = await capsules.findById(input.capsuleId);
    if (!record || record.homeId !== home.id || record.authorUserId !== input.userId) {
      throw new NotFoundError('Capsule not found');
    }
    const now = input.now ?? new Date();
    await capsules.deleteById(record.id);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}
