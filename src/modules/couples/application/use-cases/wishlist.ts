import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { WishlistRepository } from '@/modules/couples/domain/repositories/wishlist-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { partnerIdOf } from '@/modules/couples/domain/types';
import {
  WISH_LIMITS,
  canEditWish,
  canSeeWish,
  normalizeBudget,
  normalizeCategory,
  normalizeCurrency,
  normalizeOwnership,
  normalizePriority,
  normalizeReaction,
  normalizeStatus,
  normalizeSurpriseStatus,
  normalizeTargetDate,
  normalizeVisibility,
  normalizeWishTitle,
  optionalText,
  orderedWishPair,
  wishSimilarity,
  wishesAreMatchable,
  type MatchStatus,
  type SurpriseStatus,
  type WishCategory,
  type WishOwnership,
  type WishPriority,
  type WishReaction,
  type WishRecord,
  type WishStatus,
  type WishVisibility,
} from '@/modules/couples/domain/wishlist';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';
import { notificationText } from '@/shared/i18n/notifications';
import type { CreateMemory } from '@/modules/couples/application/use-cases/memories';
import type { UpsertMeetup } from '@/modules/couples/application/use-cases/meetup-milestones';

export const WISHLIST_UPDATE_EVENT = 'partner:wishlist:update';

type MediaUrlResolver = (key: string) => Promise<string | null>;

export interface WishReactionView {
  reaction: WishReaction;
  mine: boolean;
  partner: boolean;
}

export interface WishCommentView {
  id: string;
  body: string;
  mine: boolean;
  createdAt: string;
}

export interface WishHistoryView {
  previousStatus: WishStatus | null;
  newStatus: WishStatus;
  mine: boolean;
  createdAt: string;
}

export interface WishView {
  id: string;
  title: string;
  description: string | null;
  category: WishCategory;
  ownership: WishOwnership;
  visibility: WishVisibility;
  priority: WishPriority;
  status: WishStatus;
  targetDate: string | null;
  estimatedBudget: number | null;
  currency: string | null;
  location: string | null;
  personalNote: string | null;
  coverUrl: string | null;
  mediaUrls: string[];
  mine: boolean;
  addedBy: 'me' | 'partner' | 'both';
  mutual: boolean;
  matchId: string | null;
  reactions: WishReactionView[];
  commentCount: number;
  canEdit: boolean;
  canDelete: boolean;
  surprise: { status: SurpriseStatus } | null;
  memoryId: string | null;
  plannedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WishDetailView extends WishView {
  comments: WishCommentView[];
  history: WishHistoryView[];
}

export interface WishlistStatistics {
  total: number;
  completed: number;
  pending: number;
  percent: number;
  categories: Record<WishCategory, { total: number; completed: number }>;
}

export interface WishMatchView {
  id: string;
  firstWishId: string;
  secondWishId: string;
  similarity: number;
  status: MatchStatus;
}

export interface WishlistView {
  wishes: WishView[];
  statistics: WishlistStatistics;
  matches: WishMatchView[];
}

export interface WishWriteInput {
  title: unknown;
  description?: unknown;
  category: unknown;
  ownership?: unknown;
  visibility?: unknown;
  priority?: unknown;
  targetDate?: unknown;
  estimatedBudget?: unknown;
  currency?: unknown;
  location?: unknown;
  personalNote?: unknown;
  coverKey?: unknown;
  mediaKeys?: unknown;
}

function membersOf(home: HomeRecord): string[] {
  return home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
}

function addedByOf(wish: WishRecord, userId: string): 'me' | 'partner' | 'both' {
  if (wish.ownership === 'both') {
    return 'both';
  }
  return wish.createdBy === userId ? 'me' : 'partner';
}

function mediaKeysOf(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ValidationError('media keys must be a list of strings');
  }
  if (value.length > WISH_LIMITS.mediaMax) {
    throw new ValidationError('too many photos');
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function coverKeyOf(value: unknown): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ValidationError('cover key must be text');
  }
  return value;
}

export class WishlistViews {
  constructor(
    private readonly dependencies: {
      wishes: WishlistRepository;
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

  async viewFor(userId: string): Promise<WishlistView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home);
    return views.get(userId) ?? emptyView();
  }

  async detailFor(userId: string, wishId: string): Promise<WishDetailView> {
    const home = await this.requireHome(userId);
    const wish = await this.requireVisibleWish(home, userId, wishId);
    const board = await this.viewFor(userId);
    const item = board.wishes.find((entry) => entry.id === wish.id);
    if (!item) {
      throw new NotFoundError('Wish not found');
    }
    const comments = await this.dependencies.wishes.listComments(wish.id);
    const history = await this.dependencies.wishes.listHistory(wish.id);
    return {
      ...item,
      comments: comments.map((comment) => ({
        id: comment.id,
        body: comment.body,
        mine: comment.userId === userId,
        createdAt: comment.createdAt.toISOString(),
      })),
      history: history.map((entry) => ({
        previousStatus: entry.previousStatus,
        newStatus: entry.newStatus,
        mine: entry.changedBy === userId,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async requireVisibleWish(
    home: HomeRecord,
    userId: string,
    wishId: string,
  ): Promise<WishRecord> {
    const wish = await this.dependencies.wishes.findWish(wishId);
    if (!wish || wish.homeId !== home.id || !canSeeWish(wish, userId)) {
      throw new NotFoundError('Wish not found');
    }
    return wish;
  }

  async viewsForHome(home: HomeRecord): Promise<Map<string, WishlistView>> {
    const records = await this.dependencies.wishes.listWishes(home.id);
    const ids = records.map((record) => record.id);
    const [media, reactions, matches, surprises] = await Promise.all([
      this.dependencies.wishes.listMedia(ids),
      this.dependencies.wishes.listReactions(ids),
      this.dependencies.wishes.listMatches(home.id),
      this.dependencies.wishes.listSurprises(ids),
    ]);
    const commentsByWish = new Map<string, number>();
    await Promise.all(
      ids.map(async (id) => {
        commentsByWish.set(id, (await this.dependencies.wishes.listComments(id)).length);
      }),
    );
    const members = membersOf(home);
    const entries = await Promise.all(
      members.map(async (memberId): Promise<readonly [string, WishlistView]> => {
        const visible = records.filter((record) => canSeeWish(record, memberId));
        const wishes = await Promise.all(
          visible.map((record) =>
            this.presentWish({
              record,
              memberId,
              home,
              media,
              reactions,
              matches,
              surprises,
              commentCount: commentsByWish.get(record.id) ?? 0,
            }),
          ),
        );
        const visibleIds = new Set(visible.map((record) => record.id));
        const matchViews = matches
          .filter(
            (match) =>
              match.status !== 'dismissed' &&
              visibleIds.has(match.firstWishId) &&
              visibleIds.has(match.secondWishId),
          )
          .map((match) => ({
            id: match.id,
            firstWishId: match.firstWishId,
            secondWishId: match.secondWishId,
            similarity: match.similarity,
            status: match.status,
          }));
        return [memberId, { wishes, statistics: statisticsOf(wishes), matches: matchViews }];
      }),
    );
    return new Map(entries);
  }

  private async presentWish(input: {
    record: WishRecord;
    memberId: string;
    home: HomeRecord;
    media: Awaited<ReturnType<WishlistRepository['listMedia']>>;
    reactions: Awaited<ReturnType<WishlistRepository['listReactions']>>;
    matches: Awaited<ReturnType<WishlistRepository['listMatches']>>;
    surprises: Awaited<ReturnType<WishlistRepository['listSurprises']>>;
    commentCount: number;
  }): Promise<WishView> {
    const { record, memberId } = input;
    const resolve = this.dependencies.resolveMediaUrl;
    const coverUrl = record.coverKey && resolve ? await resolve(record.coverKey) : null;
    const mediaUrls = (
      await Promise.all(
        input.media
          .filter((item) => item.wishId === record.id)
          .map(async (item) => (resolve ? resolve(item.mediaKey) : null)),
      )
    ).filter((url): url is string => Boolean(url));
    const partnerId = partnerIdOf(input.home, memberId);
    const wishReactions = input.reactions.filter((item) => item.wishId === record.id);
    const grouped = new Map<WishReaction, WishReactionView>();
    for (const item of wishReactions) {
      const current = grouped.get(item.reaction) ?? {
        reaction: item.reaction,
        mine: false,
        partner: false,
      };
      if (item.userId === memberId) {
        current.mine = true;
      } else if (partnerId && item.userId === partnerId) {
        current.partner = true;
      }
      grouped.set(item.reaction, current);
    }
    const confirmed = input.matches.find(
      (match) =>
        match.status !== 'dismissed' &&
        (match.firstWishId === record.id || match.secondWishId === record.id),
    );
    const surprise = input.surprises.find((item) => item.wishId === record.id);
    const surpriseView =
      surprise && surprise.plannerUserId === memberId ? { status: surprise.status } : null;
    return {
      id: record.id,
      title: record.title,
      description: record.description,
      category: record.category,
      ownership: record.ownership,
      visibility: record.visibility,
      priority: record.priority,
      status: record.status,
      targetDate: record.targetDate ? String(record.targetDate).slice(0, 10) : null,
      estimatedBudget: record.estimatedBudget,
      currency: record.currency,
      location: record.location,
      personalNote: record.createdBy === memberId ? record.personalNote : null,
      coverUrl,
      mediaUrls,
      mine: record.createdBy === memberId,
      addedBy: addedByOf(record, memberId),
      mutual: confirmed?.status === 'confirmed' || confirmed?.status === 'pending',
      matchId: confirmed?.id ?? null,
      reactions: [...grouped.values()],
      commentCount: input.commentCount,
      canEdit: canEditWish(record, memberId),
      canDelete: canEditWish(record, memberId),
      surprise: surpriseView,
      memoryId: record.memoryId,
      plannedAt: record.plannedAt?.toISOString() ?? null,
      completedAt: record.completedAt?.toISOString() ?? null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}

function emptyView(): WishlistView {
  return {
    wishes: [],
    statistics: statisticsOf([]),
    matches: [],
  };
}

function statisticsOf(wishes: WishView[]): WishlistStatistics {
  const categories: WishlistStatistics['categories'] = {
    places: { total: 0, completed: 0 },
    experiences: { total: 0, completed: 0 },
    things: { total: 0, completed: 0 },
    future: { total: 0, completed: 0 },
  };
  let completed = 0;
  for (const wish of wishes) {
    categories[wish.category].total += 1;
    if (wish.status === 'completed') {
      completed += 1;
      categories[wish.category].completed += 1;
    }
  }
  const total = wishes.length;
  return {
    total,
    completed,
    pending: total - completed,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    categories,
  };
}

async function broadcastViews(
  views: WishlistViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
): Promise<void> {
  const memberViews = await views.viewsForHome(home);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, WISHLIST_UPDATE_EVENT, view);
  }
}

async function notifyPartner(input: {
  home: HomeRecord;
  actorId: string;
  presence?: PresenceReader;
  notifier?: PartnerNotifier;
  titleKey: string;
  bodyKey: string;
  wishId: string;
}): Promise<void> {
  const partnerId = partnerIdOf(input.home, input.actorId);
  if (!partnerId || !input.notifier) {
    return;
  }
  if (input.presence && (await input.presence.isOnline(partnerId))) {
    return;
  }
  await input.notifier.notify(partnerId, {
    title: notificationText('en', input.titleKey),
    body: notificationText('en', input.bodyKey),
    data: { type: 'wishlist', wishId: input.wishId },
  });
}

function assertMediaKey(key: string, homeId: string): void {
  if (!mediaKeyBelongsTo(key, homeId, 'snap-photo')) {
    throw new ValidationError('That photo does not belong to this home');
  }
}

async function detectMatches(
  wishes: WishlistRepository,
  home: HomeRecord,
  created: WishRecord,
  now: Date,
): Promise<boolean> {
  if (created.visibility !== 'shared') {
    return false;
  }
  const others = (await wishes.listWishes(home.id)).filter((wish) =>
    wishesAreMatchable(created, wish),
  );
  let found = false;
  for (const other of others) {
    const score = wishSimilarity(created, other);
    if (score < WISH_LIMITS.matchThreshold) {
      continue;
    }
    const [firstWishId, secondWishId] = orderedWishPair(created.id, other.id);
    const existing = await wishes.findMatchPair(firstWishId, secondWishId);
    if (existing) {
      continue;
    }
    await wishes.insertMatch({
      id: randomUUID(),
      homeId: home.id,
      firstWishId,
      secondWishId,
      similarity: score,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    found = true;
  }
  return found;
}

interface MutationDeps {
  wishes: WishlistRepository;
  views: WishlistViews;
  publisher: RealtimePublisher;
  presence?: PresenceReader;
  notifier?: PartnerNotifier;
}

export class GetWishlist {
  constructor(private readonly dependencies: { views: WishlistViews }) {}
  execute(input: { userId: string }): Promise<WishlistView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}

export class GetWish {
  constructor(private readonly dependencies: { views: WishlistViews }) {}
  execute(input: { userId: string; wishId: string }): Promise<WishDetailView> {
    return this.dependencies.views.detailFor(input.userId, input.wishId);
  }
}

export class CreateWish {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date } & WishWriteInput): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const coverKey = coverKeyOf(input.coverKey);
    const mediaKeys = mediaKeysOf(input.mediaKeys);
    if (coverKey) {
      assertMediaKey(coverKey, home.id);
    }
    for (const key of mediaKeys) {
      assertMediaKey(key, home.id);
    }
    const record: WishRecord = {
      id: randomUUID(),
      homeId: home.id,
      createdBy: input.userId,
      title: normalizeWishTitle(input.title),
      description: optionalText(input.description, WISH_LIMITS.descriptionMax, 'description'),
      category: normalizeCategory(input.category),
      ownership: normalizeOwnership(input.ownership ?? 'both'),
      visibility: normalizeVisibility(input.visibility ?? 'shared'),
      priority: normalizePriority(input.priority),
      status: 'dreamed',
      targetDate: normalizeTargetDate(input.targetDate),
      estimatedBudget: normalizeBudget(input.estimatedBudget),
      currency: normalizeCurrency(input.currency),
      location: optionalText(input.location, WISH_LIMITS.locationMax, 'location'),
      personalNote: optionalText(input.personalNote, WISH_LIMITS.noteMax, 'personal note'),
      coverKey,
      plannedAt: null,
      memoryId: null,
      completedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await wishes.insertWish(record);
    await wishes.insertHistory({
      id: randomUUID(),
      wishId: record.id,
      changedBy: input.userId,
      previousStatus: null,
      newStatus: 'dreamed',
      createdAt: now,
    });
    for (const key of mediaKeys) {
      await wishes.insertMedia({
        id: randomUUID(),
        wishId: record.id,
        mediaKey: key,
        uploadedBy: input.userId,
        createdAt: now,
      });
    }
    const matched = await detectMatches(wishes, home, record, now);
    await broadcastViews(views, home, publisher);
    if (record.visibility === 'shared') {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        titleKey: matched ? 'wishlist.mutual.title' : 'wishlist.created.title',
        bodyKey: matched ? 'wishlist.mutual.body' : 'wishlist.created.body',
        wishId: record.id,
      });
    }
    return views.viewFor(input.userId);
  }
}

export class UpdateWish {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(
    input: { userId: string; wishId: string; now?: Date } & Partial<WishWriteInput>,
  ): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    if (!canEditWish(wish, input.userId)) {
      throw new NotFoundError('Wish not found');
    }
    const now = input.now ?? new Date();
    const coverKey =
      input.coverKey === undefined ? wish.coverKey : coverKeyOf(input.coverKey);
    if (coverKey) {
      assertMediaKey(coverKey, home.id);
    }
    const next: WishRecord = {
      ...wish,
      title: input.title === undefined ? wish.title : normalizeWishTitle(input.title),
      description:
        input.description === undefined
          ? wish.description
          : optionalText(input.description, WISH_LIMITS.descriptionMax, 'description'),
      category:
        input.category === undefined ? wish.category : normalizeCategory(input.category),
      ownership:
        input.ownership === undefined ? wish.ownership : normalizeOwnership(input.ownership),
      visibility:
        input.visibility === undefined
          ? wish.visibility
          : normalizeVisibility(input.visibility),
      priority:
        input.priority === undefined ? wish.priority : normalizePriority(input.priority),
      targetDate:
        input.targetDate === undefined
          ? wish.targetDate
          : normalizeTargetDate(input.targetDate),
      estimatedBudget:
        input.estimatedBudget === undefined
          ? wish.estimatedBudget
          : normalizeBudget(input.estimatedBudget),
      currency:
        input.currency === undefined ? wish.currency : normalizeCurrency(input.currency),
      location:
        input.location === undefined
          ? wish.location
          : optionalText(input.location, WISH_LIMITS.locationMax, 'location'),
      personalNote:
        input.personalNote === undefined
          ? wish.personalNote
          : optionalText(input.personalNote, WISH_LIMITS.noteMax, 'personal note'),
      coverKey,
      updatedAt: now,
    };
    await wishes.saveWish(next);
    if (input.mediaKeys !== undefined) {
      const mediaKeys = mediaKeysOf(input.mediaKeys);
      for (const key of mediaKeys) {
        assertMediaKey(key, home.id);
      }
      await wishes.deleteMedia(wish.id);
      for (const key of mediaKeys) {
        await wishes.insertMedia({
          id: randomUUID(),
          wishId: wish.id,
          mediaKey: key,
          uploadedBy: input.userId,
          createdAt: now,
        });
      }
    }
    await detectMatches(wishes, home, next, now);
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class DeleteWish {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; wishId: string; now?: Date }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    if (!canEditWish(wish, input.userId)) {
      throw new NotFoundError('Wish not found');
    }
    const now = input.now ?? new Date();
    await wishes.saveWish({ ...wish, deletedAt: now, updatedAt: now });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class ChangeWishStatus {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    wishId: string;
    status: unknown;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    const nextStatus = normalizeStatus(input.status);
    if (wish.status === nextStatus) {
      return views.viewFor(input.userId);
    }
    const now = input.now ?? new Date();
    await wishes.saveWish({
      ...wish,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? now : null,
      updatedAt: now,
    });
    await wishes.insertHistory({
      id: randomUUID(),
      wishId: wish.id,
      changedBy: input.userId,
      previousStatus: wish.status,
      newStatus: nextStatus,
      createdAt: now,
    });
    await broadcastViews(views, home, publisher);
    if (wish.visibility === 'shared' && nextStatus === 'completed') {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        titleKey: 'wishlist.completed.title',
        bodyKey: 'wishlist.completed.body',
        wishId: wish.id,
      });
    }
    return views.viewFor(input.userId);
  }
}

export class ReactToWish {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    wishId: string;
    reaction: unknown;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    const now = input.now ?? new Date();
    await wishes.upsertReaction({
      id: randomUUID(),
      wishId: wish.id,
      userId: input.userId,
      reaction: normalizeReaction(input.reaction),
      createdAt: now,
    });
    await broadcastViews(views, home, publisher);
    if (wish.visibility === 'shared' && wish.createdBy !== input.userId) {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        titleKey: 'wishlist.reacted.title',
        bodyKey: 'wishlist.reacted.body',
        wishId: wish.id,
      });
    }
    return views.viewFor(input.userId);
  }
}

export class RemoveWishReaction {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; wishId: string }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    await views.requireVisibleWish(home, input.userId, input.wishId);
    await wishes.deleteReaction(input.wishId, input.userId);
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class CommentOnWish {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    wishId: string;
    body: unknown;
    now?: Date;
  }): Promise<WishDetailView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    const body = optionalText(input.body, WISH_LIMITS.commentMax, 'comment');
    if (!body) {
      throw new ValidationError('comment is required');
    }
    const now = input.now ?? new Date();
    await wishes.insertComment({
      id: randomUUID(),
      wishId: wish.id,
      userId: input.userId,
      body,
      createdAt: now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    if (wish.visibility === 'shared' && wish.createdBy !== input.userId) {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        titleKey: 'wishlist.commented.title',
        bodyKey: 'wishlist.commented.body',
        wishId: wish.id,
      });
    }
    return views.detailFor(input.userId, wish.id);
  }
}

export class DeleteWishComment {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    wishId: string;
    commentId: string;
  }): Promise<WishDetailView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    await views.requireVisibleWish(home, input.userId, input.wishId);
    const comment = await wishes.findComment(input.commentId);
    if (!comment || comment.wishId !== input.wishId || comment.userId !== input.userId) {
      throw new NotFoundError('Comment not found');
    }
    await wishes.deleteComment(comment.id);
    await broadcastViews(views, home, publisher);
    return views.detailFor(input.userId, input.wishId);
  }
}

export class ConfirmWishMatch {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    matchId: string;
    dismiss?: boolean;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const match = await wishes.findMatch(input.matchId);
    if (!match || match.homeId !== home.id) {
      throw new NotFoundError('Match not found');
    }
    const first = await views.requireVisibleWish(home, input.userId, match.firstWishId);
    const second = await views.requireVisibleWish(home, input.userId, match.secondWishId);
    void first;
    void second;
    const now = input.now ?? new Date();
    await wishes.saveMatch({
      ...match,
      status: input.dismiss ? 'dismissed' : 'confirmed',
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class PlanWishSurprise {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    wishId: string;
    status?: unknown;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    if (wish.createdBy === input.userId || wish.visibility !== 'shared') {
      throw new NotFoundError('Wish not found');
    }
    const existing = await wishes.findSurprise(wish.id);
    if (existing && existing.plannerUserId !== input.userId) {
      throw new ConflictError('This surprise is already being planned');
    }
    const now = input.now ?? new Date();
    await wishes.saveSurprise({
      wishId: wish.id,
      plannerUserId: input.userId,
      status: normalizeSurpriseStatus(input.status ?? 'planning'),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class EndWishSurprise {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; wishId: string }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    await views.requireVisibleWish(home, input.userId, input.wishId);
    const surprise = await wishes.findSurprise(input.wishId);
    if (!surprise || surprise.plannerUserId !== input.userId) {
      throw new NotFoundError('Surprise not found');
    }
    await wishes.deleteSurprise(input.wishId);
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}

export class PickRandomWish {
  constructor(private readonly dependencies: { views: WishlistViews }) {}

  async execute(input: {
    userId: string;
    excludeIds?: string[];
  }): Promise<{ wish: WishView | null }> {
    const view = await this.dependencies.views.viewFor(input.userId);
    const exclude = new Set(input.excludeIds ?? []);
    const eligible = view.wishes.filter(
      (wish) =>
        wish.visibility === 'shared' &&
        wish.status !== 'completed' &&
        !exclude.has(wish.id),
    );
    const pool =
      eligible.length > 0
        ? eligible
        : view.wishes.filter(
            (wish) => wish.visibility === 'shared' && wish.status !== 'completed',
          );
    if (pool.length === 0) {
      return { wish: null };
    }
    const index = Math.floor(Math.random() * pool.length);
    return { wish: pool[index] ?? null };
  }
}

export class CompleteWish {
  constructor(
    private readonly dependencies: MutationDeps & { createMemory?: CreateMemory },
  ) {}

  async execute(input: {
    userId: string;
    wishId: string;
    mediaKey?: string;
    note?: string;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    const now = input.now ?? new Date();
    let memoryId = wish.memoryId;
    if (input.mediaKey && this.dependencies.createMemory && wish.visibility === 'shared') {
      assertMediaKey(input.mediaKey, home.id);
      const memory = await this.dependencies.createMemory.execute({
        userId: input.userId,
        kind: 'snap',
        mediaKey: input.mediaKey,
        note: input.note ?? wish.title,
        now,
      });
      memoryId = memory.id;
    }
    if (wish.status !== 'completed') {
      await wishes.insertHistory({
        id: randomUUID(),
        wishId: wish.id,
        changedBy: input.userId,
        previousStatus: wish.status,
        newStatus: 'completed',
        createdAt: now,
      });
    }
    await wishes.saveWish({
      ...wish,
      status: 'completed',
      completedAt: wish.completedAt ?? now,
      memoryId,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    if (wish.visibility === 'shared') {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        titleKey: 'wishlist.completed.title',
        bodyKey: 'wishlist.completed.body',
        wishId: wish.id,
      });
    }
    return views.viewFor(input.userId);
  }
}

export class PlanWishDate {
  constructor(
    private readonly dependencies: MutationDeps & { upsertMeetup?: UpsertMeetup },
  ) {}

  async execute(input: {
    userId: string;
    wishId: string;
    meetupAt: Date;
    now?: Date;
  }): Promise<WishlistView> {
    const { wishes, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const wish = await views.requireVisibleWish(home, input.userId, input.wishId);
    if (wish.category !== 'places' && wish.category !== 'experiences') {
      throw new ValidationError('Only places and experiences can become a date');
    }
    const now = input.now ?? new Date();
    if (this.dependencies.upsertMeetup) {
      await this.dependencies.upsertMeetup.execute({
        userId: input.userId,
        title: wish.title,
        meetupAt: input.meetupAt,
        now,
      });
    }
    if (wish.status === 'dreamed') {
      await wishes.insertHistory({
        id: randomUUID(),
        wishId: wish.id,
        changedBy: input.userId,
        previousStatus: wish.status,
        newStatus: 'planning',
        createdAt: now,
      });
    }
    await wishes.saveWish({
      ...wish,
      status: wish.status === 'completed' ? wish.status : 'planning',
      plannedAt: input.meetupAt,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher);
    return views.viewFor(input.userId);
  }
}
