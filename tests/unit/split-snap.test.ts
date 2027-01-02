import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  SplitSnapMemoryRepository,
  SplitSnapSessionRepository,
} from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  splitSnapThemeForDate,
  type SplitSnapMemoryRecord,
  type SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  GetSplitSnap,
  GetSplitSnapTimeline,
  ResetSplitSnap,
  SetSplitSnapVault,
  SplitSnapViews,
  StartSplitSnap,
  SubmitSplitSnap,
  SPLIT_SNAP_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/split-snap';
import { ConflictError } from '@/shared/errors/app-error';
import type { PartnerNotifier, RealtimePublisher } from '@/modules/vinyl/application/ports';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-24T10:00:00.000Z');

const PHOTO_A = `vinyl/${HOME_ID}/snap-photo/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`;
const PHOTO_B = `vinyl/${HOME_ID}/snap-photo/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg`;
const FOREIGN = `vinyl/44444444-4444-4444-8444-444444444444/snap-photo/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.jpg`;

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
  linkedAt: new Date('2024-12-24T00:00:00.000Z'),
} as unknown as HomeRecord;

const pendingHome = {
  ...linkedHome,
  status: 'pending',
  invitedId: null,
} as unknown as HomeRecord;

class FakeSessions implements SplitSnapSessionRepository {
  byHome = new Map<string, SplitSnapSessionRecord>();

  async findSessionByHomeId(homeId: string): Promise<SplitSnapSessionRecord | null> {
    return this.byHome.get(homeId) ?? null;
  }

  async upsertSession(record: SplitSnapSessionRecord): Promise<void> {
    this.byHome.set(record.homeId, record);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    this.byHome.delete(homeId);
  }
}

class FakeMemories implements SplitSnapMemoryRepository {
  items: SplitSnapMemoryRecord[] = [];
  vault = new Set<string>();

  async create(record: SplitSnapMemoryRecord): Promise<void> {
    this.items.unshift(record);
  }

  async findById(memoryId: string): Promise<SplitSnapMemoryRecord | null> {
    return this.items.find(item => item.id === memoryId) ?? null;
  }

  async listByHomeId(homeId: string): Promise<SplitSnapMemoryRecord[]> {
    return this.items.filter(item => item.homeId === homeId);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    this.items = this.items.filter(item => item.homeId !== homeId);
  }

  async vaultedIds(userId: string): Promise<Set<string>> {
    return new Set(
      [...this.vault]
        .filter(key => key.startsWith(`${userId}:`))
        .map(key => key.slice(userId.length + 1)),
    );
  }

  async setVaulted(userId: string, memoryId: string, saved: boolean): Promise<void> {
    const key = `${userId}:${memoryId}`;
    if (saved) {
      this.vault.add(key);
    } else {
      this.vault.delete(key);
    }
  }
}

function makeRig(options: { home: HomeRecord | null }) {
  const sessions = new FakeSessions();
  const memories = new FakeMemories();
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const pushes: Array<{ userId: string; title: string }> = [];
  const couples = {
    findActiveForUser: async (userId: string) =>
      options.home && (userId === USER_A || userId === USER_B) ? options.home : null,
  } as unknown as CoupleRepository;
  const publisher = {
    toHome: () => undefined,
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, payload });
    },
  } as unknown as RealtimePublisher;
  const notifier = {
    notify: async (userId: string, message: { title: string }) => {
      pushes.push({ userId, title: message.title });
    },
  } as unknown as PartnerNotifier;
  const views = new SplitSnapViews({
    sessions,
    memories,
    couples,
    resolveMediaUrl: async key => `https://media.test/${key}`,
  });
  const deps = { sessions, memories, views, publisher, notifier };
  return {
    sessions,
    memories,
    sent,
    pushes,
    get: new GetSplitSnap(deps),
    start: new StartSplitSnap(deps),
    submit: new SubmitSplitSnap(deps),
    reset: new ResetSplitSnap(deps),
    timeline: new GetSplitSnapTimeline({ memories, views }),
    vault: new SetSplitSnapVault({ memories, views }),
  };
}

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('daily theme', () => {
  it('picks a stable theme for a challenge day', () => {
    expect(splitSnapThemeForDate('2026-12-25')).toBe(splitSnapThemeForDate('2026-12-25'));
  });
});

describe('start', () => {
  it('opens today\'s challenge without a capture clock', async () => {
    const rig = makeRig({ home: linkedHome });
    const viewA = await rig.start.execute({ userId: USER_A, now: NOW });
    expect(viewA.phase).toBe('open');
    expect(viewA.challengeDate).toBe('2026-12-24');
    expect(viewA.themeId).toBe(splitSnapThemeForDate('2026-12-24'));
    expect(viewA.startedByMe).toBe(true);
    const viewB = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(viewB.phase).toBe('open');
    expect(viewB.startedByMe).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: SPLIT_SNAP_UPDATE_EVENT }),
    );
  });

  it('stores a custom theme when starting a round', async () => {
    const rig = makeRig({ home: linkedHome });
    const view = await rig.start.execute({
      userId: USER_A,
      now: NOW,
      customTheme: 'The mess on our desks',
    });
    expect(view.themeId).toBe('custom');
    expect(view.themeLabel).toBe('The mess on our desks');
    const partner = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(partner.themeLabel).toBe('The mess on our desks');
  });

  it('returns the open round on a second start and refuses unlinked play', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    const again = await rig.start.execute({ userId: USER_B, now: at(1000) });
    expect(again.phase).toBe('open');
    expect(again.startedByMe).toBe(false);
    const pending = makeRig({ home: pendingHome });
    await expect(pending.start.execute({ userId: USER_A, now: NOW })).rejects.toBeInstanceOf(
      ConflictError,
    );
    await expect(rig.get.execute({ userId: USER_C, now: NOW })).rejects.toThrow(/Home not found/);
  });
});

describe('submit and reveal', () => {
  it('hides the partner photo until both have posted one photo', async () => {
    const rig = makeRig({ home: linkedHome });
    const afterA = await rig.submit.execute({
      userId: USER_A,
      mediaKey: PHOTO_A,
      camera: 'back',
      now: at(1000),
    });
    expect(afterA.phase).toBe('open');
    expect(afterA.youSubmitted).toBe(true);
    expect(afterA.yourPhotoUrl).toContain(PHOTO_A);
    expect(afterA.yourCamera).toBe('back');
    expect(afterA.partnerSubmitted).toBe(false);
    expect(afterA.partnerPhotoUrl).toBeNull();

    const viewB = await rig.get.execute({ userId: USER_B, now: at(2000) });
    expect(viewB.partnerSubmitted).toBe(true);
    expect(viewB.partnerPhotoUrl).toBeNull();
    expect(viewB.youSubmitted).toBe(false);
  });

  it('reveals one split photograph hours later and notifies both partners', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.submit.execute({
      userId: USER_A,
      mediaKey: PHOTO_A,
      camera: 'front',
      now: at(1000),
    });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      mediaKey: PHOTO_B,
      camera: 'back',
      now: at(6 * 60 * 60 * 1000),
    });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.yourPhotoUrl).toContain(PHOTO_B);
    expect(revealed.partnerPhotoUrl).toContain(PHOTO_A);
    expect(revealed.partnerCamera).toBe('front');
    expect(revealed.roundsPlayed).toBe(1);
    expect(revealed.latestMemoryId).toBeTruthy();
    expect(rig.pushes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: USER_A }),
        expect.objectContaining({ userId: USER_B }),
      ]),
    );

    const timeline = await rig.timeline.execute({ userId: USER_A });
    expect(timeline.items).toHaveLength(1);
    expect(timeline.items[0]?.anniversary).toBe(true);
    expect(timeline.items[0]?.yourPhotoUrl).toContain(PHOTO_A);
  });

  it('refuses a double post and a foreign key', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.submit.execute({
      userId: USER_A,
      mediaKey: PHOTO_A,
      camera: 'back',
      now: at(1000),
    });
    await expect(
      rig.submit.execute({
        userId: USER_A,
        mediaKey: PHOTO_A,
        camera: 'front',
        now: at(2000),
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      rig.submit.execute({
        userId: USER_B,
        mediaKey: FOREIGN,
        camera: 'back',
        now: at(3000),
      }),
    ).rejects.toThrow(/uploaded for this home/);
  });

  it('keeps waiting after the old two-minute mark', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.submit.execute({
      userId: USER_A,
      mediaKey: PHOTO_A,
      camera: 'back',
      now: at(1000),
    });
    const later = await rig.get.execute({ userId: USER_B, now: at(120_000) });
    expect(later.phase).toBe('open');
    expect(later.partnerSubmitted).toBe(true);
    expect(later.partnerPhotoUrl).toBeNull();
  });
});

describe('vault and reset', () => {
  it('saves a favourite and keeps it after the live round resets', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.submit.execute({
      userId: USER_A,
      mediaKey: PHOTO_A,
      camera: 'back',
      now: at(1000),
    });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      mediaKey: PHOTO_B,
      camera: 'front',
      now: at(2000),
    });
    const memoryId = revealed.latestMemoryId;
    expect(memoryId).toBeTruthy();
    const saved = await rig.vault.execute({
      userId: USER_A,
      memoryId: memoryId ?? '',
      saved: true,
      now: at(3000),
    });
    expect(saved.favorited).toBe(true);
    const vault = await rig.timeline.execute({ userId: USER_A, vaultOnly: true });
    expect(vault.items).toHaveLength(1);

    const view = await rig.reset.execute({ userId: USER_B, now: at(4000) });
    expect(view.phase).toBe('idle');
    expect(view.yourPhotoUrl).toBeNull();
    expect(view.roundsPlayed).toBe(1);
    const owner = await rig.get.execute({ userId: USER_A, now: at(4000) });
    expect(owner.vaultCount).toBe(1);
  });
});
