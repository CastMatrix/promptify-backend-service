import { DomainException } from '@/shared/domain/domain-exception';

export const WISH_CATEGORIES = ['places', 'experiences', 'things', 'future'] as const;
export const WISH_OWNERSHIPS = ['me', 'partner', 'both'] as const;
export const WISH_VISIBILITIES = ['private', 'shared', 'secret'] as const;
export const WISH_PRIORITIES = ['someday', 'soon', 'must'] as const;
export const WISH_STATUSES = ['dreamed', 'planning', 'in_progress', 'completed'] as const;
export const WISH_REACTIONS = ['love', 'emotional', 'excited', 'want', 'dreamy'] as const;
export const SURPRISE_STATUSES = ['planning', 'purchased', 'ready'] as const;
export const MATCH_STATUSES = ['pending', 'confirmed', 'dismissed'] as const;

export type WishCategory = (typeof WISH_CATEGORIES)[number];
export type WishOwnership = (typeof WISH_OWNERSHIPS)[number];
export type WishVisibility = (typeof WISH_VISIBILITIES)[number];
export type WishPriority = (typeof WISH_PRIORITIES)[number];
export type WishStatus = (typeof WISH_STATUSES)[number];
export type WishReaction = (typeof WISH_REACTIONS)[number];
export type SurpriseStatus = (typeof SURPRISE_STATUSES)[number];
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const WISH_LIMITS = {
  titleMax: 80,
  descriptionMax: 500,
  locationMax: 120,
  noteMax: 280,
  commentMax: 280,
  mediaMax: 6,
  matchThreshold: 0.34,
};

export interface WishRecord {
  id: string;
  homeId: string;
  createdBy: string;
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
  coverKey: string | null;
  plannedAt: Date | null;
  memoryId: string | null;
  completedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WishMediaRecord {
  id: string;
  wishId: string;
  mediaKey: string;
  uploadedBy: string;
  createdAt: Date;
}

export interface WishReactionRecord {
  id: string;
  wishId: string;
  userId: string;
  reaction: WishReaction;
  createdAt: Date;
}

export interface WishCommentRecord {
  id: string;
  wishId: string;
  userId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WishHistoryRecord {
  id: string;
  wishId: string;
  changedBy: string;
  previousStatus: WishStatus | null;
  newStatus: WishStatus;
  createdAt: Date;
}

export interface WishMatchRecord {
  id: string;
  homeId: string;
  firstWishId: string;
  secondWishId: string;
  similarity: number;
  status: MatchStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface WishSurpriseRecord {
  wishId: string;
  plannerUserId: string;
  status: SurpriseStatus;
  createdAt: Date;
  updatedAt: Date;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new DomainException('INVALID_WISH', `${field} is invalid`);
}

export function normalizeWishTitle(value: unknown): string {
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_WISH', 'title must be text');
  }
  const title = value.trim();
  if (title.length < 1 || title.length > WISH_LIMITS.titleMax) {
    throw new DomainException('INVALID_WISH', 'title must be 1 to 80 characters');
  }
  return title;
}

export function optionalText(value: unknown, max: number, field: string): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainException('INVALID_WISH', `${field} must be text`);
  }
  const text = value.trim();
  if (text.length > max) {
    throw new DomainException('INVALID_WISH', `${field} is too long`);
  }
  return text.length > 0 ? text : null;
}

export function normalizeCategory(value: unknown): WishCategory {
  return oneOf(value, WISH_CATEGORIES, 'category');
}
export function normalizeOwnership(value: unknown): WishOwnership {
  return oneOf(value, WISH_OWNERSHIPS, 'ownership');
}
export function normalizeVisibility(value: unknown): WishVisibility {
  return oneOf(value, WISH_VISIBILITIES, 'visibility');
}
export function normalizePriority(value: unknown): WishPriority {
  return oneOf(value ?? 'someday', WISH_PRIORITIES, 'priority');
}
export function normalizeStatus(value: unknown): WishStatus {
  return oneOf(value, WISH_STATUSES, 'status');
}
export function normalizeReaction(value: unknown): WishReaction {
  return oneOf(value, WISH_REACTIONS, 'reaction');
}
export function normalizeSurpriseStatus(value: unknown): SurpriseStatus {
  return oneOf(value, SURPRISE_STATUSES, 'surprise status');
}

export function normalizeBudget(value: unknown): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 10_000_000) {
    throw new DomainException('INVALID_WISH', 'budget must be a whole number');
  }
  return value;
}

export function normalizeCurrency(value: unknown): string | null {
  const text = optionalText(value, 8, 'currency');
  return text ? text.toUpperCase() : null;
}

export function normalizeTargetDate(value: unknown): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new DomainException('INVALID_WISH', 'target date must be YYYY-MM-DD');
  }
  return value;
}

/** Private wishes stay with the creator. Shared and secret wishes are visible to both so a partner can plan a surprise. */
export function canSeeWish(wish: WishRecord, userId: string): boolean {
  if (wish.deletedAt) {
    return false;
  }
  if (wish.visibility === 'private') {
    return wish.createdBy === userId;
  }
  return true;
}

export function canEditWish(wish: WishRecord, userId: string): boolean {
  return wish.createdBy === userId && !wish.deletedAt;
}

const STOP = new Set(['the', 'a', 'an', 'to', 'at', 'our', 'we', 'and', 'of', 'for', 'in', 'on']);

export function wishTokens(title: string, description: string | null): Set<string> {
  const raw = `${title} ${description ?? ''}`.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  return new Set(
    raw
      .split(/\s+/)
      .map(token => token.trim())
      .filter(token => token.length > 2 && !STOP.has(token)),
  );
}

export function wishSimilarity(a: WishRecord, b: WishRecord): number {
  const left = wishTokens(a.title, a.description);
  const right = wishTokens(b.title, b.description);
  if (left.size === 0 || right.size === 0) {
    return 0;
  }
  let overlap = 0;
  for (const token of left) {
    if (right.has(token)) {
      overlap += 1;
    }
  }
  const union = new Set([...left, ...right]).size;
  const jaccard = union === 0 ? 0 : overlap / union;
  return a.category === b.category ? Math.min(1, jaccard + 0.15) : jaccard;
}

export function wishesAreMatchable(a: WishRecord, b: WishRecord): boolean {
  return (
    a.id !== b.id &&
    a.createdBy !== b.createdBy &&
    a.visibility === 'shared' &&
    b.visibility === 'shared' &&
    a.status !== 'completed' &&
    b.status !== 'completed' &&
    !a.deletedAt &&
    !b.deletedAt
  );
}

export function orderedWishPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}
