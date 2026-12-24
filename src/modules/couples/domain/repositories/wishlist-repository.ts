import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  WishCommentRecord,
  WishHistoryRecord,
  WishMatchRecord,
  WishMediaRecord,
  WishReactionRecord,
  WishRecord,
  WishSurpriseRecord,
} from '@/modules/couples/domain/wishlist';

export interface WishlistRepository {
  insertWish(record: WishRecord, ctx?: PersistenceContext): Promise<void>;
  saveWish(record: WishRecord, ctx?: PersistenceContext): Promise<void>;
  findWish(id: string, ctx?: PersistenceContext): Promise<WishRecord | null>;
  listWishes(homeId: string, ctx?: PersistenceContext): Promise<WishRecord[]>;
  insertMedia(record: WishMediaRecord, ctx?: PersistenceContext): Promise<void>;
  listMedia(wishIds: string[], ctx?: PersistenceContext): Promise<WishMediaRecord[]>;
  deleteMedia(wishId: string, ctx?: PersistenceContext): Promise<void>;
  upsertReaction(record: WishReactionRecord, ctx?: PersistenceContext): Promise<void>;
  deleteReaction(wishId: string, userId: string, ctx?: PersistenceContext): Promise<void>;
  listReactions(wishIds: string[], ctx?: PersistenceContext): Promise<WishReactionRecord[]>;
  insertComment(record: WishCommentRecord, ctx?: PersistenceContext): Promise<void>;
  findComment(id: string, ctx?: PersistenceContext): Promise<WishCommentRecord | null>;
  deleteComment(id: string, ctx?: PersistenceContext): Promise<void>;
  listComments(wishId: string, ctx?: PersistenceContext): Promise<WishCommentRecord[]>;
  insertHistory(record: WishHistoryRecord, ctx?: PersistenceContext): Promise<void>;
  listHistory(wishId: string, ctx?: PersistenceContext): Promise<WishHistoryRecord[]>;
  insertMatch(record: WishMatchRecord, ctx?: PersistenceContext): Promise<void>;
  saveMatch(record: WishMatchRecord, ctx?: PersistenceContext): Promise<void>;
  findMatch(id: string, ctx?: PersistenceContext): Promise<WishMatchRecord | null>;
  findMatchPair(
    firstWishId: string,
    secondWishId: string,
    ctx?: PersistenceContext,
  ): Promise<WishMatchRecord | null>;
  listMatches(homeId: string, ctx?: PersistenceContext): Promise<WishMatchRecord[]>;
  saveSurprise(record: WishSurpriseRecord, ctx?: PersistenceContext): Promise<void>;
  findSurprise(wishId: string, ctx?: PersistenceContext): Promise<WishSurpriseRecord | null>;
  deleteSurprise(wishId: string, ctx?: PersistenceContext): Promise<void>;
  listSurprises(wishIds: string[], ctx?: PersistenceContext): Promise<WishSurpriseRecord[]>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
