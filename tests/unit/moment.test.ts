import {
  CreateCustomOccasion,
  CreateMoment,
  DeleteCustomOccasion,
  DeleteMoment,
  GetMoments,
  MomentViews,
  RespondToMoment,
  MOMENT_UPDATE_EVENT,
  type MomentsView,
} from '@/modules/couples/application/use-cases/moment';
import type {
  CustomOccasionRecord,
  MomentResponseRecord,
  SpecialMomentRecord,
} from '@/modules/couples/domain/moment';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const NOW = new Date('2026-12-12T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeMoments(): MomentRepository {
  const records = new Map<string, SpecialMomentRecord>();
  const responses = new Map<string, MomentResponseRecord>();
  return {
    listResponses: async (ids) =>
      [...responses.values()].filter((response) => ids.includes(response.momentId)),
    saveResponse: async (momentId, userId, patch) => {
      const key = `${momentId}:${userId}`;
      const current = responses.get(key) ?? {
        momentId,
        userId,
        favorite: false,
        reaction: null,
        comment: null,
      };
      responses.set(key, { ...current, ...patch });
    },
    insert: async (record) => {
      records.set(record.id, record);
    },
    listByHomeId: async (homeId) =>
      [...records.values()]
        .filter((record) => record.homeId === homeId)
        .sort(
          (a, b) =>
            b.occurredAt.getTime() - a.occurredAt.getTime() ||
            b.createdAt.getTime() - a.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    findById: async (id) => records.get(id) ?? null,
    deleteById: async (id) => {
      records.delete(id);
    },
    deleteByHomeId: async (homeId) => {
      for (const [id, record] of records) {
        if (record.homeId === homeId) {
          records.delete(id);
        }
      }
    },
  };
}

function fakeOccasions(): CustomOccasionRepository {
  const records = new Map<string, CustomOccasionRecord>();
  return {
    insert: async (record) => {
      records.set(record.id, record);
    },
    listByHomeId: async (homeId) =>
      [...records.values()]
        .filter((record) => record.homeId === homeId)
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    findById: async (id) => records.get(id) ?? null,
    deleteById: async (id) => {
      records.delete(id);
    },
    deleteByHomeId: async (homeId) => {
      for (const [id, record] of records) {
        if (record.homeId === homeId) {
          records.delete(id);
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

interface SentView {
  userId: string;
  event: string;
  view: MomentsView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as MomentsView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup() {
  const moments = fakeMoments();
  const occasions = fakeOccasions();
  const views = new MomentViews({
    moments,
    occasions,
    couples: fakeCouples(),
    resolveMediaUrl: async (key: string) => `signed://${key}`,
  });
  const sent: SentView[] = [];
  const deps = { moments, occasions, views, publisher: fakePublisher(sent) };
  return {
    moments,
    occasions,
    sent,
    create: new CreateMoment(deps),
    del: new DeleteMoment(deps),
    respond: new RespondToMoment(deps),
    createOccasion: new CreateCustomOccasion(deps),
    deleteOccasion: new DeleteCustomOccasion(deps),
    get: new GetMoments({ views }),
  };
}

const baseMoment = {
  emoji: '💍',
  title: 'Our anniversary dinner',
  note: 'The place by the lake',
  occasionRef: 'anniversary',
  occasionLabel: 'Anniversary',
  occurredAt: '2026-11-02T19:00:00.000Z',
  now: NOW,
};

describe('CreateMoment sharing', () => {
  it('shows the moment to both partners with viewer-relative mine flags', async () => {
    const rig = setup();
    const view = await rig.create.execute({ ...baseMoment, userId: USER_A });

    expect(view.moments[0]).toMatchObject({
      title: 'Our anniversary dinner',
      emoji: '💍',
      occasionRef: 'anniversary',
      occasionLabel: 'Anniversary',
      note: 'The place by the lake',
      mediaType: null,
      mediaUrl: null,
      mine: true,
    });

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.moments[0]).toMatchObject({
      title: 'Our anniversary dinner',
      mine: false,
    });

    expect(rig.sent.length).toBeGreaterThanOrEqual(2);
    expect(rig.sent.every((entry) => entry.event === MOMENT_UPDATE_EVENT)).toBe(true);
  });

  it('signs photo and video media for both members', async () => {
    const rig = setup();
    await rig.create.execute({
      ...baseMoment,
      userId: USER_A,
      mediaType: 'photo',
      mediaKey: 'vinyl/x/reveal-photo/beach.jpg',
    });
    await rig.create.execute({
      ...baseMoment,
      userId: USER_B,
      title: 'Rain dance',
      emoji: '🌧️',
      occasionRef: 'rain',
      occasionLabel: 'Rain',
      mediaType: 'video',
      mediaKey: 'vinyl/x/capsule-video/rain.mp4',
      occurredAt: '2026-12-01T18:00:00.000Z',
    });

    const partnerView = await rig.get.execute({ userId: USER_A });
    const video = partnerView.moments.find((m) => m.mediaType === 'video');
    const photo = partnerView.moments.find((m) => m.mediaType === 'photo');
    expect(photo?.mediaUrl).toBe('signed://vinyl/x/reveal-photo/beach.jpg');
    expect(video?.mediaUrl).toBe('signed://vinyl/x/capsule-video/rain.mp4');
    expect(video?.mine).toBe(false);
  });

  it('orders moments newest occurrence first', async () => {
    const rig = setup();
    await rig.create.execute({
      ...baseMoment,
      userId: USER_A,
      title: 'Older',
      occurredAt: '2026-10-01T10:00:00.000Z',
    });
    const view = await rig.create.execute({
      ...baseMoment,
      userId: USER_A,
      title: 'Newer',
      occurredAt: '2026-12-01T10:00:00.000Z',
    });
    expect(view.moments.map((m) => m.title)).toEqual(['Newer', 'Older']);
  });
});

describe('keepsake details', () => {
  it('keeps category, template, place, stickers and the whole gallery in order', async () => {
    const rig = setup();
    const view = await rig.create.execute({
      ...baseMoment,
      userId: USER_A,
      category: 'adventure',
      template: 'vintage',
      locationName: ' Goa ',
      stickers: ['🌊'],
      media: [
        { mediaKey: 'one.jpg', mediaType: 'photo' },
        { mediaKey: 'two.mp4', mediaType: 'video' },
      ],
    });
    expect(view.moments[0]).toMatchObject({
      category: 'adventure',
      template: 'vintage',
      locationName: 'Goa',
      stickers: ['🌊'],
      mediaType: 'photo',
      mediaUrl: 'signed://one.jpg',
      media: [
        { mediaType: 'photo', url: 'signed://one.jpg' },
        { mediaType: 'video', url: 'signed://two.mp4' },
      ],
    });
  });

  it('refuses unknown categories and oversized galleries', async () => {
    const rig = setup();
    await expect(
      rig.create.execute({ ...baseMoment, userId: USER_A, category: 'nope' }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_CATEGORY' });
    await expect(
      rig.create.execute({
        ...baseMoment,
        userId: USER_A,
        media: Array.from({ length: 9 }, (_, i) => ({
          mediaKey: `${i}.jpg`,
          mediaType: 'photo',
        })),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_MEDIA' });
  });
});

describe('RespondToMoment', () => {
  it('keeps each partner’s response separate and patches one field at a time', async () => {
    const rig = setup();
    const created = await rig.create.execute({ ...baseMoment, userId: USER_A });
    const momentId = created.moments[0]!.id;
    await rig.respond.execute({ userId: USER_B, momentId, reaction: '🥹' });
    await rig.respond.execute({ userId: USER_B, momentId, comment: 'Again, please' });
    const view = await rig.respond.execute({ userId: USER_A, momentId, favorite: true });

    expect(view.moments[0]).toMatchObject({
      favorite: true,
      partnerFavorite: false,
      myReaction: null,
      partnerReaction: '🥹',
      partnerComment: 'Again, please',
    });
    const cleared = await rig.respond.execute({ userId: USER_B, momentId, reaction: null });
    expect(cleared.moments[0]).toMatchObject({
      myReaction: null,
      myComment: 'Again, please',
      partnerFavorite: true,
    });
  });

  it('hides moments outside the caller’s home', async () => {
    const rig = setup();
    await expect(
      rig.respond.execute({
        userId: USER_A,
        momentId: '44444444-4444-4444-8444-444444444444',
        favorite: true,
      }),
    ).rejects.toThrow('Moment not found');
  });
});

describe('DeleteMoment', () => {
  it('only the author can delete, and removal syncs to the partner', async () => {
    const rig = setup();
    const created = await rig.create.execute({ ...baseMoment, userId: USER_A });
    const id = created.moments[0]!.id;

    await expect(rig.del.execute({ userId: USER_B, momentId: id })).rejects.toThrow(
      'Moment not found',
    );

    const view = await rig.del.execute({ userId: USER_A, momentId: id });
    expect(view.moments).toHaveLength(0);
    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.moments).toHaveLength(0);
  });
});

describe('custom occasions', () => {
  it('creates a couple-made occasion both phones can pick', async () => {
    const rig = setup();
    const view = await rig.createOccasion.execute({
      userId: USER_A,
      emoji: '📚',
      label: 'Bookshop day',
      now: NOW,
    });
    expect(view.occasions[0]).toMatchObject({
      emoji: '📚',
      label: 'Bookshop day',
      mine: true,
    });

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.occasions[0]).toMatchObject({
      label: 'Bookshop day',
      mine: false,
    });
  });

  it('refuses duplicate occasion names (case-insensitive)', async () => {
    const rig = setup();
    await rig.createOccasion.execute({
      userId: USER_A,
      emoji: '📚',
      label: 'Bookshop day',
      now: NOW,
    });
    await expect(
      rig.createOccasion.execute({
        userId: USER_B,
        emoji: '☕',
        label: '  bookshop DAY ',
        now: NOW,
      }),
    ).rejects.toThrow('already exists');
  });

  it('only the creator can delete an occasion, and its moments keep their snapshot', async () => {
    const rig = setup();
    const withOccasion = await rig.createOccasion.execute({
      userId: USER_A,
      emoji: '📚',
      label: 'Bookshop day',
      now: NOW,
    });
    const occasionId = withOccasion.occasions[0]!.id;
    await rig.create.execute({
      ...baseMoment,
      userId: USER_B,
      emoji: '📚',
      title: 'Found it hidden in the stacks',
      occasionRef: occasionId,
      occasionLabel: 'Bookshop day',
    });

    await expect(
      rig.deleteOccasion.execute({ userId: USER_B, occasionId }),
    ).rejects.toThrow('Occasion not found');

    const view = await rig.deleteOccasion.execute({
      userId: USER_A,
      occasionId,
    });
    expect(view.occasions).toHaveLength(0);
    expect(view.moments[0]).toMatchObject({
      occasionRef: occasionId,
      occasionLabel: 'Bookshop day',
      emoji: '📚',
    });
  });
});

describe('validation', () => {
  it('rejects bad moments', async () => {
    const rig = setup();
    await expect(
      rig.create.execute({ ...baseMoment, userId: USER_A, title: '   ' }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_TITLE' });
    await expect(
      rig.create.execute({ ...baseMoment, userId: USER_A, emoji: 'x'.repeat(33) }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_EMOJI' });
    await expect(
      rig.create.execute({ ...baseMoment, userId: USER_A, occasionLabel: '' }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_OCCASION' });
    await expect(
      rig.create.execute({
        ...baseMoment,
        userId: USER_A,
        occurredAt: '2027-06-01T10:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_DATE' });
    await expect(
      rig.create.execute({ ...baseMoment, userId: USER_A, occurredAt: 'nope' }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_DATE' });
    await expect(
      rig.create.execute({
        ...baseMoment,
        userId: USER_A,
        mediaType: 'video',
        mediaKey: undefined,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_MEDIA' });
    await expect(
      rig.create.execute({
        ...baseMoment,
        userId: USER_A,
        mediaKey: 'vinyl/x/reveal-photo/beach.jpg',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MOMENT_MEDIA' });
  });

  it('rejects bad custom occasions and callers without a home', async () => {
    const rig = setup();
    await expect(
      rig.createOccasion.execute({
        userId: USER_A,
        emoji: '📚',
        label: 'x'.repeat(41),
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_OCCASION_LABEL' });
    await expect(
      rig.create.execute({ ...baseMoment, userId: 'nobody' }),
    ).rejects.toThrow('Home not found');
  });
});

describe('GetMoments', () => {
  it('starts empty before anyone saves a moment', async () => {
    const rig = setup();
    await expect(rig.get.execute({ userId: USER_A })).resolves.toEqual({
      moments: [],
      occasions: [],
    });
  });
});
