import { randomUUID } from 'node:crypto';
import {
  ConflictError,
  NotFoundError,
} from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import {
  assertValidCustomOccasion,
  assertValidMoment,
  assertValidMomentResponse,
  type MomentCategory,
  type MomentMediaType,
  type MomentResponsePatch,
  type MomentTemplate,
} from '@/modules/couples/domain/moment';
import type { HomeRecord } from '@/modules/couples/domain/types';

export const MOMENT_UPDATE_EVENT = 'partner:moment:update';

export interface MomentViewItem {
  id: string;
  emoji: string;
  title: string;
  note: string | null;
  occasionRef: string;
  occasionLabel: string;
  occurredAt: string;
  mediaType: MomentMediaType | null;
  mediaUrl: string | null;
  category: MomentCategory | null;
  template: MomentTemplate | null;
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  capturedAt: string | null;
  locationSource: string | null;
  stickers: string[];
  media: { mediaType: MomentMediaType; url: string | null }[];
  favorite: boolean;
  partnerFavorite: boolean;
  myReaction: string | null;
  partnerReaction: string | null;
  myComment: string | null;
  partnerComment: string | null;
  mine: boolean;
  createdAt: string;
}

export interface CustomOccasionView {
  id: string;
  emoji: string;
  label: string;
  mine: boolean;
}

/** Shared vault view: moments and custom occasions, viewer-relative `mine` flags. */
export interface MomentsView {
  moments: MomentViewItem[];
  occasions: CustomOccasionView[];
}

type MediaUrlResolver = (key: string) => Promise<string | null>;

/** Builds per-member moment views and resolves signed media URLs at read time. */
export class MomentViews {
  constructor(
    private readonly dependencies: {
      moments: MomentRepository;
      occasions: CustomOccasionRepository;
      couples: CoupleRepository;
      resolveMediaUrl?: MediaUrlResolver;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string): Promise<MomentsView> {
    const home = await this.requireHome(userId);
    return this.viewForHome(home, userId);
  }

  async viewForHome(home: HomeRecord, viewerUserId: string): Promise<MomentsView> {
    const { moments, occasions, resolveMediaUrl } = this.dependencies;
    const [records, occasionRecords] = await Promise.all([
      moments.listByHomeId(home.id),
      occasions.listByHomeId(home.id),
    ]);
    const responses = await moments.listResponses(records.map((record) => record.id));
    const viewMoments = await Promise.all(
      records.map(async (record) => {
        const attachments =
          record.gallery.length > 0
            ? record.gallery
            : record.mediaKey && record.mediaType
              ? [{ mediaKey: record.mediaKey, mediaType: record.mediaType }]
              : [];
        const media = await Promise.all(
          attachments.map(async (item) => ({
            mediaType: item.mediaType,
            url: resolveMediaUrl ? await resolveMediaUrl(item.mediaKey) : null,
          })),
        );
        const own = responses.find(
          (response) => response.momentId === record.id && response.userId === viewerUserId,
        );
        const other = responses.find(
          (response) => response.momentId === record.id && response.userId !== viewerUserId,
        );
        return {
          id: record.id,
          emoji: record.emoji,
          title: record.title,
          note: record.note,
          occasionRef: record.occasionRef,
          occasionLabel: record.occasionLabel,
          occurredAt: record.occurredAt.toISOString(),
          mediaType: record.mediaType,
          mediaUrl: media[0]?.url ?? null,
          category: record.category,
          template: record.template,
          locationName: record.locationName,
          latitude: record.latitude,
          longitude: record.longitude,
          capturedAt: record.capturedAt ? record.capturedAt.toISOString() : null,
          locationSource: record.locationSource,
          stickers: record.stickers,
          media,
          favorite: own?.favorite ?? false,
          partnerFavorite: other?.favorite ?? false,
          myReaction: own?.reaction ?? null,
          partnerReaction: other?.reaction ?? null,
          myComment: own?.comment ?? null,
          partnerComment: other?.comment ?? null,
          mine: record.authorUserId === viewerUserId,
          createdAt: record.createdAt.toISOString(),
        };
      }),
    );
    return {
      moments: viewMoments,
      occasions: occasionRecords.map((record) => ({
        id: record.id,
        emoji: record.emoji,
        label: record.label,
        mine: record.createdByUserId === viewerUserId,
      })),
    };
  }

  async viewsForHome(home: HomeRecord): Promise<Map<string, MomentsView>> {
    const memberIds = [home.creatorId, home.invitedId].filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    );
    const entries = await Promise.all(
      memberIds.map(
        async (memberId) =>
          [memberId, await this.viewForHome(home, memberId)] as const,
      ),
    );
    return new Map(entries);
  }
}

async function broadcastViews(
  views: MomentViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
): Promise<void> {
  const memberViews = await views.viewsForHome(home);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, MOMENT_UPDATE_EVENT, view);
  }
}

interface MutationDeps {
  moments: MomentRepository;
  occasions: CustomOccasionRepository;
  views: MomentViews;
  publisher: RealtimePublisher;
}

/** Saves a new moment into the shared vault and syncs both phones. */
export class CreateMoment {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    emoji: string;
    title: string;
    note?: string;
    occasionRef: string;
    occasionLabel: string;
    occurredAt: string | Date;
    mediaType?: MomentMediaType;
    mediaKey?: string;
    category?: string;
    template?: string;
    locationName?: string;
    latitude?: number | null;
    longitude?: number | null;
    capturedAt?: string | null;
    locationSource?: string | null;
    stickers?: string[];
    media?: {
      mediaKey: string;
      mediaType: string;
      capturedAt?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    }[];
    now?: Date;
  }): Promise<MomentsView> {
    const { moments, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const normalized = assertValidMoment(input, now);
    await moments.insert({
      id: randomUUID(),
      homeId: home.id,
      authorUserId: input.userId,
      emoji: normalized.emoji,
      title: normalized.title,
      note: normalized.note,
      occasionRef: normalized.occasionRef,
      occasionLabel: normalized.occasionLabel,
      occurredAt: normalized.occurredAt,
      mediaKey: normalized.mediaKey,
      mediaType: normalized.mediaType,
      category: normalized.category,
      template: normalized.template,
      locationName: normalized.locationName,
      latitude: normalized.latitude,
      longitude: normalized.longitude,
      capturedAt: normalized.capturedAt,
      locationSource: normalized.locationSource,
      stickers: normalized.stickers,
      gallery: normalized.gallery,
      createdAt: now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Saves the caller's own favourite, reaction or comment on any shared moment. */
export class RespondToMoment {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(
    input: { userId: string; momentId: string } & MomentResponsePatch,
  ): Promise<MomentsView> {
    const { moments, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record = await moments.findById(input.momentId);
    if (!record || record.homeId !== home.id) {
      throw new NotFoundError('Moment not found');
    }
    await moments.saveResponse(record.id, input.userId, assertValidMomentResponse(input));
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Removes one of the caller's own moments. Other members' moments look nonexistent. */
export class DeleteMoment {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; momentId: string }): Promise<MomentsView> {
    const { moments, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record = await moments.findById(input.momentId);
    if (
      !record ||
      record.homeId !== home.id ||
      record.authorUserId !== input.userId
    ) {
      throw new NotFoundError('Moment not found');
    }
    await moments.deleteById(record.id);
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Adds a couple-made occasion type (own emoji + name) both phones can pick. */
export class CreateCustomOccasion {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    emoji: string;
    label: string;
    now?: Date;
  }): Promise<MomentsView> {
    const { occasions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const normalized = assertValidCustomOccasion(input);
    const existing = await occasions.listByHomeId(home.id);
    const duplicate = existing.some(
      (record) =>
        record.label.toLowerCase() === normalized.label.toLowerCase(),
    );
    if (duplicate) {
      throw new ConflictError('An occasion with this name already exists');
    }
    const now = input.now ?? new Date();
    await occasions.insert({
      id: randomUUID(),
      homeId: home.id,
      createdByUserId: input.userId,
      emoji: normalized.emoji,
      label: normalized.label,
      createdAt: now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/**
 * Removes one of the caller's own custom occasions. Moments saved under it
 * keep their emoji/label snapshot, so nothing else changes.
 */
export class DeleteCustomOccasion {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    occasionId: string;
  }): Promise<MomentsView> {
    const { occasions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record = await occasions.findById(input.occasionId);
    if (
      !record ||
      record.homeId !== home.id ||
      record.createdByUserId !== input.userId
    ) {
      throw new NotFoundError('Occasion not found');
    }
    await occasions.deleteById(record.id);
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

/** Reads the caller's shared moments vault view. */
export class GetMoments {
  constructor(private readonly dependencies: { views: MomentViews }) {}

  async execute(input: { userId: string }): Promise<MomentsView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}
