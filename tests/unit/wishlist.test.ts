import {
  ChangeWishStatus,
  CompleteWish,
  ConfirmWishMatch,
  CreateWish,
  DeleteWish,
  GetWish,
  GetWishlist,
  PickRandomWish,
  PlanWishSurprise,
  ReactToWish,
  RemoveWishReaction,
  UpdateWish,
  WishlistViews,
  WISHLIST_UPDATE_EVENT,
  type WishlistView,
} from '@/modules/couples/application/use-cases/wishlist';
import type { WishlistRepository } from '@/modules/couples/domain/repositories/wishlist-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type {
  WishCommentRecord,
  WishHistoryRecord,
  WishMatchRecord,
  WishMediaRecord,
  WishReactionRecord,
  WishRecord,
  WishSurpriseRecord,
} from '@/modules/couples/domain/wishlist';
import { wishSimilarity } from '@/modules/couples/domain/wishlist';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';
import { NotFoundError } from '@/shared/errors/app-error';

const NOW = new Date('2026-12-20T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeWishes(): WishlistRepository {
  const wishes = new Map<string, WishRecord>();
  const media: WishMediaRecord[] = [];
  const reactions: WishReactionRecord[] = [];
  const comments: WishCommentRecord[] = [];
  const history: WishHistoryRecord[] = [];
  const matches: WishMatchRecord[] = [];
  const surprises = new Map<string, WishSurpriseRecord>();
  return {
    insertWish: async (record) => {
      wishes.set(record.id, record);
    },
    saveWish: async (record) => {
      wishes.set(record.id, record);
    },
    findWish: async (id) => wishes.get(id) ?? null,
    listWishes: async (homeId) =>
      [...wishes.values()].filter((wish) => wish.homeId === homeId && !wish.deletedAt),
    insertMedia: async (record) => {
      media.push(record);
    },
    listMedia: async (wishIds) => media.filter((item) => wishIds.includes(item.wishId)),
    deleteMedia: async (wishId) => {
      for (let i = media.length - 1; i >= 0; i -= 1) {
        if (media[i]?.wishId === wishId) {
          media.splice(i, 1);
        }
      }
    },
    upsertReaction: async (record) => {
      const index = reactions.findIndex(
        (item) => item.wishId === record.wishId && item.userId === record.userId,
      );
      if (index >= 0) {
        reactions[index] = { ...reactions[index]!, reaction: record.reaction };
        return;
      }
      reactions.push(record);
    },
    deleteReaction: async (wishId, userId) => {
      const index = reactions.findIndex(
        (item) => item.wishId === wishId && item.userId === userId,
      );
      if (index >= 0) {
        reactions.splice(index, 1);
      }
    },
    listReactions: async (wishIds) =>
      reactions.filter((item) => wishIds.includes(item.wishId)),
    insertComment: async (record) => {
      comments.push(record);
    },
    findComment: async (id) => comments.find((item) => item.id === id) ?? null,
    deleteComment: async (id) => {
      const index = comments.findIndex((item) => item.id === id);
      if (index >= 0) {
        comments.splice(index, 1);
      }
    },
    listComments: async (wishId) => comments.filter((item) => item.wishId === wishId),
    insertHistory: async (record) => {
      history.push(record);
    },
    listHistory: async (wishId) => history.filter((item) => item.wishId === wishId),
    insertMatch: async (record) => {
      matches.push(record);
    },
    saveMatch: async (record) => {
      const index = matches.findIndex((item) => item.id === record.id);
      if (index >= 0) {
        matches[index] = record;
      }
    },
    findMatch: async (id) => matches.find((item) => item.id === id) ?? null,
    findMatchPair: async (firstWishId, secondWishId) =>
      matches.find(
        (item) => item.firstWishId === firstWishId && item.secondWishId === secondWishId,
      ) ?? null,
    listMatches: async (homeId) => matches.filter((item) => item.homeId === homeId),
    saveSurprise: async (record) => {
      surprises.set(record.wishId, record);
    },
    findSurprise: async (wishId) => surprises.get(wishId) ?? null,
    deleteSurprise: async (wishId) => {
      surprises.delete(wishId);
    },
    listSurprises: async (wishIds) =>
      [...surprises.values()].filter((item) => wishIds.includes(item.wishId)),
    deleteByHomeId: async (homeId) => {
      for (const [id, wish] of wishes) {
        if (wish.homeId === homeId) {
          wishes.delete(id);
        }
      }
    },
  };
}

function fakeCouples(): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      userId === USER_A || userId === USER_B ? home : null,
  } as unknown as CoupleRepository;
}

function setup() {
  const wishes = fakeWishes();
  const views = new WishlistViews({
    wishes,
    couples: fakeCouples(),
    resolveMediaUrl: async (key: string) => `signed://${key}`,
  });
  const sent: Array<{ userId: string; event: string; view: WishlistView }> = [];
  const publisher = {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as WishlistView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
  const deps = { wishes, views, publisher };
  return {
    wishes,
    views,
    sent,
    create: new CreateWish(deps),
    update: new UpdateWish(deps),
    del: new DeleteWish(deps),
    status: new ChangeWishStatus(deps),
    react: new ReactToWish(deps),
    unreact: new RemoveWishReaction(deps),
    surprise: new PlanWishSurprise(deps),
    confirm: new ConfirmWishMatch(deps),
    complete: new CompleteWish(deps),
    random: new PickRandomWish({ views }),
    get: new GetWishlist({ views }),
    detail: new GetWish({ views }),
  };
}

describe('wishlist', () => {
  it('creates a shared wish the partner can see', async () => {
    const rig = setup();
    const view = await rig.create.execute({
      userId: USER_A,
      title: 'Watch the sunset at the beach',
      category: 'experiences',
      visibility: 'shared',
      now: NOW,
    });
    expect(view.wishes).toHaveLength(1);
    expect(view.statistics.total).toBe(1);
    const partner = await rig.get.execute({ userId: USER_B });
    expect(partner.wishes[0]?.title).toBe('Watch the sunset at the beach');
    expect(rig.sent.some((item) => item.event === WISHLIST_UPDATE_EVENT)).toBe(true);
  });

  it('hides private wishes from the partner and keeps secret wishes visible', async () => {
    const rig = setup();
    await rig.create.execute({
      userId: USER_A,
      title: 'A private note',
      category: 'future',
      visibility: 'private',
      now: NOW,
    });
    await rig.create.execute({
      userId: USER_A,
      title: 'A secret gift',
      category: 'things',
      visibility: 'secret',
      now: NOW,
    });
    const mine = await rig.get.execute({ userId: USER_A });
    const partner = await rig.get.execute({ userId: USER_B });
    expect(mine.wishes).toHaveLength(2);
    expect(partner.wishes).toHaveLength(1);
    expect(partner.wishes[0]?.title).toBe('A secret gift');
  });

  it('never leaks surprise progress to the wish owner', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'A film camera',
      category: 'things',
      visibility: 'shared',
      now: NOW,
    });
    const wishId = created.wishes[0]!.id;
    await rig.surprise.execute({
      userId: USER_B,
      wishId,
      status: 'planning',
      now: NOW,
    });
    const owner = await rig.get.execute({ userId: USER_A });
    const planner = await rig.get.execute({ userId: USER_B });
    expect(owner.wishes[0]?.surprise).toBeNull();
    expect(planner.wishes[0]?.surprise).toEqual({ status: 'planning' });
    const ownerPush = rig.sent.filter((item) => item.userId === USER_A).at(-1);
    expect(ownerPush?.view.wishes[0]?.surprise).toBeNull();
  });

  it('lets the creator edit and blocks the partner', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'Kyoto in spring',
      category: 'places',
      now: NOW,
    });
    const wishId = created.wishes[0]!.id;
    await rig.update.execute({
      userId: USER_A,
      wishId,
      title: 'Kyoto in cherry blossom',
      now: NOW,
    });
    await expect(
      rig.update.execute({ userId: USER_B, wishId, title: 'Nope', now: NOW }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('records status history and can reopen a completed wish', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'Picnic',
      category: 'experiences',
      now: NOW,
    });
    const wishId = created.wishes[0]!.id;
    await rig.status.execute({
      userId: USER_B,
      wishId,
      status: 'completed',
      now: NOW,
    });
    await rig.status.execute({
      userId: USER_A,
      wishId,
      status: 'dreamed',
      now: NOW,
    });
    const detail = await rig.detail.execute({ userId: USER_A, wishId });
    expect(detail.history.map((entry) => entry.newStatus)).toEqual([
      'dreamed',
      'completed',
      'dreamed',
    ]);
    expect(detail.status).toBe('dreamed');
  });

  it('keeps one reaction per person and can remove it', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'Northern lights',
      category: 'places',
      now: NOW,
    });
    const wishId = created.wishes[0]!.id;
    await rig.react.execute({ userId: USER_B, wishId, reaction: 'love', now: NOW });
    const updated = await rig.react.execute({
      userId: USER_B,
      wishId,
      reaction: 'dreamy',
      now: NOW,
    });
    expect(updated.wishes[0]?.reactions).toEqual([
      { reaction: 'dreamy', mine: true, partner: false },
    ]);
    const cleared = await rig.unreact.execute({ userId: USER_B, wishId });
    expect(cleared.wishes[0]?.reactions).toEqual([]);
  });

  it('detects a mutual dream without merging the wishes', async () => {
    const rig = setup();
    await rig.create.execute({
      userId: USER_A,
      title: 'Watch the sunset at the beach',
      description: 'A quiet evening together',
      category: 'experiences',
      visibility: 'shared',
      now: NOW,
    });
    const second = await rig.create.execute({
      userId: USER_B,
      title: 'Beach sunset picnic together',
      description: 'Watch the sunset',
      category: 'experiences',
      visibility: 'shared',
      now: NOW,
    });
    expect(second.matches.length).toBeGreaterThan(0);
    expect(second.wishes).toHaveLength(2);
    const matchId = second.matches[0]!.id;
    const confirmed = await rig.confirm.execute({
      userId: USER_A,
      matchId,
      now: NOW,
    });
    expect(confirmed.matches[0]?.status).toBe('confirmed');
  });

  it('does not match private wishes', async () => {
    const rig = setup();
    await rig.create.execute({
      userId: USER_A,
      title: 'Watch the sunset at the beach',
      category: 'experiences',
      visibility: 'private',
      now: NOW,
    });
    const second = await rig.create.execute({
      userId: USER_B,
      title: 'Watch the sunset at the beach',
      category: 'experiences',
      visibility: 'shared',
      now: NOW,
    });
    expect(second.matches).toHaveLength(0);
  });

  it('picks only unfinished shared wishes', async () => {
    const rig = setup();
    await rig.create.execute({
      userId: USER_A,
      title: 'Secret plan',
      category: 'things',
      visibility: 'secret',
      now: NOW,
    });
    const shared = await rig.create.execute({
      userId: USER_A,
      title: 'Night market',
      category: 'experiences',
      visibility: 'shared',
      now: NOW,
    });
    const pick = await rig.random.execute({ userId: USER_B });
    expect(pick.wish?.id).toBe(shared.wishes.find((wish) => wish.title === 'Night market')?.id);
  });

  it('completes a wish and keeps it on the board', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'Cook together',
      category: 'experiences',
      now: NOW,
    });
    const wishId = created.wishes[0]!.id;
    const done = await rig.complete.execute({ userId: USER_A, wishId, now: NOW });
    expect(done.wishes[0]?.status).toBe('completed');
    expect(done.statistics.completed).toBe(1);
  });

  it('rejects a blank title and a stranger', async () => {
    const rig = setup();
    await expect(
      rig.create.execute({
        userId: USER_A,
        title: '   ',
        category: 'future',
        now: NOW,
      }),
    ).rejects.toThrow();
    await expect(rig.get.execute({ userId: USER_C })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('soft-deletes a wish so the partner no longer sees it', async () => {
    const rig = setup();
    const created = await rig.create.execute({
      userId: USER_A,
      title: 'Temporary dream',
      category: 'future',
      now: NOW,
    });
    await rig.del.execute({
      userId: USER_A,
      wishId: created.wishes[0]!.id,
      now: NOW,
    });
    const partner = await rig.get.execute({ userId: USER_B });
    expect(partner.wishes).toHaveLength(0);
  });

  it('scores similar wishes above the match threshold', () => {
    const left = {
      title: 'Watch the sunset at the beach',
      description: 'A quiet evening',
      category: 'experiences',
    } as WishRecord;
    const right = {
      title: 'Beach sunset picnic together',
      description: 'Watch the sunset',
      category: 'experiences',
    } as WishRecord;
    expect(wishSimilarity(left, right)).toBeGreaterThanOrEqual(0.34);
  });
});
