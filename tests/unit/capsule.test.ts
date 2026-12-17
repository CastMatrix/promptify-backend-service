import {
  CAPSULE_UPDATE_EVENT,
  CapsuleViews,
  CreateCapsule,
  DeleteCapsule,
  GetCapsules,
  OpenCapsule,
  type CapsulesView,
} from '@/modules/couples/application/use-cases/capsule';
import type { TimeCapsuleRecord } from '@/modules/couples/domain/capsule';
import type { CapsuleRepository } from '@/modules/couples/domain/repositories/capsule-repository';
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

const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const IN_WEEK = at(7 * 24 * 60 * 60).toISOString();

function fakeCapsules(): CapsuleRepository {
  const records = new Map<string, TimeCapsuleRecord>();
  return {
    insert: async (record) => {
      records.set(record.id, record);
    },
    listByHomeId: async (homeId) =>
      [...records.values()]
        .filter((record) => record.homeId === homeId)
        .sort(
          (a, b) =>
            a.unlockAt.getTime() - b.unlockAt.getTime() ||
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    findById: async (id) => records.get(id) ?? null,
    markOpened: async (id, when) => {
      const record = records.get(id);
      if (record) {
        records.set(id, { ...record, openedAt: when, updatedAt: when });
      }
    },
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
  view: CapsulesView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as CapsulesView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup() {
  const capsules = fakeCapsules();
  const clockRef = { now: NOW };
  const views = new CapsuleViews({
    capsules,
    couples: fakeCouples(),
    resolveMediaUrl: async (key: string) => `signed://${key}`,
    clock: () => clockRef.now,
  });
  const sent: SentView[] = [];
  const deps = { capsules, views, publisher: fakePublisher(sent) };
  return {
    capsules,
    views,
    sent,
    create: new CreateCapsule(deps),
    open: new OpenCapsule(deps),
    del: new DeleteCapsule(deps),
    get: new GetCapsules({ views }),
    setNow: (when: Date) => {
      clockRef.now = when;
    },
  };
}

async function seedLetter(rig: ReturnType<typeof setup>) {
  const view = await rig.create.execute({
    userId: USER_A,
    title: 'For our anniversary',
    body: 'Dear you, a year ago today…',
    mediaType: 'letter',
    unlockAt: IN_WEEK,
    now: NOW,
  });
  return { view, id: view.capsules[0]!.id };
}

describe('CreateCapsule secrecy', () => {
  it('keeps a sealed letter hidden from the partner but readable by the author', async () => {
    const rig = setup();
    const { view } = await seedLetter(rig);

    expect(view.capsules[0]).toMatchObject({
      title: 'For our anniversary',
      mediaType: 'letter',
      mine: true,
      unlocked: false,
      body: 'Dear you, a year ago today…',
      mediaUrl: null,
      openedAt: null,
    });

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.capsules[0]).toMatchObject({
      mine: false,
      unlocked: false,
      body: null,
      mediaUrl: null,
    });

    // Creation pushed a viewer-relative view to both members.
    expect(rig.sent.length).toBeGreaterThanOrEqual(2);
    expect(rig.sent.every((entry) => entry.event === CAPSULE_UPDATE_EVENT)).toBe(true);
    const lastForB = [...rig.sent].reverse().find((entry) => entry.userId === USER_B);
    expect(lastForB?.view.capsules[0]?.body).toBeNull();
  });

  it('signs photo media only for members who may read the capsule', async () => {
    const rig = setup();
    const authorView = await rig.create.execute({
      userId: USER_A,
      title: 'Beach day',
      body: 'Our first trip',
      mediaType: 'photo',
      mediaKey: 'homes/x/beach.jpg',
      unlockAt: IN_WEEK,
      now: NOW,
    });
    expect(authorView.capsules[0]).toMatchObject({
      mediaType: 'photo',
      mediaUrl: 'signed://homes/x/beach.jpg',
      body: 'Our first trip',
    });

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.capsules[0]?.mediaUrl).toBeNull();
    expect(partnerView.capsules[0]?.body).toBeNull();

    rig.setNow(at(8 * 24 * 60 * 60));
    const unlockedPartnerView = await rig.get.execute({ userId: USER_B });
    expect(unlockedPartnerView.capsules[0]).toMatchObject({
      unlocked: true,
      mediaUrl: 'signed://homes/x/beach.jpg',
      body: 'Our first trip',
    });
  });
});

describe('unlock moment', () => {
  it('reveals the letter after the unlock time without stamping openedAt', async () => {
    const rig = setup();
    await seedLetter(rig);

    rig.setNow(at(7 * 24 * 60 * 60 + 3600));
    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.capsules[0]).toMatchObject({
      unlocked: true,
      body: 'Dear you, a year ago today…',
      openedAt: null,
    });
  });
});

describe('OpenCapsule', () => {
  it('blocks the partner before unlock and the author preview does not stamp', async () => {
    const rig = setup();
    const { id } = await seedLetter(rig);

    await expect(
      rig.open.execute({ userId: USER_B, capsuleId: id, now: NOW }),
    ).rejects.toThrow('still sealed');

    const preview = await rig.open.execute({ userId: USER_A, capsuleId: id, now: NOW });
    expect(preview.capsules[0]?.openedAt).toBeNull();
    expect(preview.capsules[0]?.body).toBe('Dear you, a year ago today…');
  });

  it('stamps openedAt on the first post-unlock open and syncs both members', async () => {
    const rig = setup();
    const { id } = await seedLetter(rig);
    const afterUnlock = at(7 * 24 * 60 * 60 + 60);
    rig.setNow(afterUnlock);

    const opened = await rig.open.execute({
      userId: USER_B,
      capsuleId: id,
      now: afterUnlock,
    });
    expect(opened.capsules[0]?.openedAt).toBe(afterUnlock.toISOString());

    const lastForA = [...rig.sent].reverse().find((entry) => entry.userId === USER_A);
    expect(lastForA?.event).toBe(CAPSULE_UPDATE_EVENT);
    expect(lastForA?.view.capsules[0]?.openedAt).toBe(afterUnlock.toISOString());

    // Opening again keeps the original stamp.
    const again = await rig.open.execute({
      userId: USER_B,
      capsuleId: id,
      now: at(9 * 24 * 60 * 60),
    });
    expect(again.capsules[0]?.openedAt).toBe(afterUnlock.toISOString());
  });

  it('throws Capsule not found for unknown ids', async () => {
    const rig = setup();
    await expect(
      rig.open.execute({
        userId: USER_A,
        capsuleId: '99999999-9999-4999-8999-999999999999',
        now: NOW,
      }),
    ).rejects.toThrow('Capsule not found');
  });
});

describe('DeleteCapsule', () => {
  it('only the author can delete, and removal syncs to the partner', async () => {
    const rig = setup();
    const { id } = await seedLetter(rig);

    await expect(
      rig.del.execute({ userId: USER_B, capsuleId: id, now: NOW }),
    ).rejects.toThrow('Capsule not found');

    const view = await rig.del.execute({ userId: USER_A, capsuleId: id, now: NOW });
    expect(view.capsules).toHaveLength(0);

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.capsules).toHaveLength(0);
  });
});

describe('validation', () => {
  it('rejects bad titles, past unlock dates, and malformed media', async () => {
    const rig = setup();
    const base = {
      userId: USER_A,
      title: 'Good title',
      body: 'Some words',
      mediaType: 'letter' as const,
      unlockAt: IN_WEEK,
      now: NOW,
    };

    await expect(
      rig.create.execute({ ...base, title: 'x'.repeat(121) }),
    ).rejects.toThrow('between 1 and 120');
    await expect(
      rig.create.execute({ ...base, title: '   ' }),
    ).rejects.toThrow('between 1 and 120');
    await expect(
      rig.create.execute({ ...base, unlockAt: at(-3600).toISOString() }),
    ).rejects.toMatchObject({ code: 'INVALID_CAPSULE_UNLOCK' });
    await expect(rig.create.execute({ ...base, body: undefined })).rejects.toMatchObject({
      code: 'INVALID_CAPSULE_BODY',
    });
    await expect(
      rig.create.execute({ ...base, mediaType: 'photo', mediaKey: undefined }),
    ).rejects.toMatchObject({ code: 'INVALID_CAPSULE_MEDIA' });
    await expect(
      rig.create.execute({ ...base, mediaType: 'video' as never }),
    ).rejects.toMatchObject({ code: 'INVALID_CAPSULE_MEDIA' });
  });

  it('throws when the caller has no home', async () => {
    const rig = setup();
    await expect(
      rig.create.execute({
        userId: 'nobody',
        title: 'Solo capsule',
        body: 'Words',
        mediaType: 'letter',
        unlockAt: IN_WEEK,
        now: NOW,
      }),
    ).rejects.toThrow('Home not found');
  });
});

describe('video capsules', () => {
  it('seals a video like a photo: hidden from the partner until unlock', async () => {
    const rig = setup();
    const authorView = await rig.create.execute({
      userId: USER_A,
      title: 'Our first dance',
      body: 'Watch this first',
      mediaType: 'video',
      mediaKey: 'vinyl/x/capsule-video/clip.mp4',
      unlockAt: IN_WEEK,
      now: NOW,
    });
    expect(authorView.capsules[0]).toMatchObject({
      mediaType: 'video',
      mediaUrl: 'signed://vinyl/x/capsule-video/clip.mp4',
      body: 'Watch this first',
    });

    const partnerView = await rig.get.execute({ userId: USER_B });
    expect(partnerView.capsules[0]).toMatchObject({
      mediaType: 'video',
      mediaUrl: null,
      body: null,
      unlocked: false,
    });

    rig.setNow(at(8 * 24 * 60 * 60));
    const unlockedPartnerView = await rig.get.execute({ userId: USER_B });
    expect(unlockedPartnerView.capsules[0]).toMatchObject({
      unlocked: true,
      mediaUrl: 'signed://vinyl/x/capsule-video/clip.mp4',
    });
  });

  it('rejects a video capsule without a media key', async () => {
    const rig = setup();
    await expect(
      rig.create.execute({
        userId: USER_A,
        title: 'No clip',
        mediaType: 'video',
        unlockAt: IN_WEEK,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CAPSULE_MEDIA' });
  });
});

describe('GetCapsules', () => {
  it('starts empty before anyone seals a capsule', async () => {
    const rig = setup();
    await expect(rig.get.execute({ userId: USER_A })).resolves.toEqual({ capsules: [] });
  });
});
