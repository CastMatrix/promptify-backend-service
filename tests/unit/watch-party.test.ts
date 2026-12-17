import {
  GetWatchParty,
  ResetWatchParty,
  SetWatchReady,
  SetWatchShow,
  StartWatchCountdown,
  WATCH_PARTY_UPDATE_EVENT,
  WatchPartyViews,
  type WatchPartyView,
} from '@/modules/couples/application/use-cases/watch-party';
import type { WatchPartyStateRecord } from '@/modules/couples/domain/watch-party';
import type { WatchPartyRepository } from '@/modules/couples/domain/repositories/watch-party-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const NOW = new Date('2026-12-17T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeParties(): WatchPartyRepository {
  let state: WatchPartyStateRecord | null = null;
  return {
    findStateByHomeId: async (homeId) => (state?.homeId === homeId ? state : null),
    upsertState: async (record) => {
      state = record;
    },
    deleteByHomeId: async (homeId) => {
      if (state?.homeId === homeId) {
        state = null;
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
  view: WatchPartyView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as WatchPartyView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup() {
  const parties = fakeParties();
  const views = new WatchPartyViews({ parties, couples: fakeCouples() });
  const sent: SentView[] = [];
  const deps = { parties, views, publisher: fakePublisher(sent) };
  return {
    parties,
    views,
    sent,
    get: new GetWatchParty({ views }),
    setShow: new SetWatchShow(deps),
    setReady: new SetWatchReady(deps),
    start: new StartWatchCountdown(deps),
    reset: new ResetWatchParty(deps),
  };
}

const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

async function bothReady(rig: ReturnType<typeof setup>) {
  await rig.setReady.execute({ userId: USER_A, ready: true, now: at(0) });
  await rig.setReady.execute({ userId: USER_B, ready: true, now: at(1) });
}

describe('WatchPartyViews', () => {
  it('starts from the empty session for both members', async () => {
    const rig = setup();
    const viewA = await rig.get.execute({ userId: USER_A, now: at(0) });
    expect(viewA).toEqual({
      platform: 'Netflix',
      title: '',
      phase: 'idle',
      startsAt: null,
      countdownMs: 3000,
      youReady: false,
      partnerReady: false,
    });
    const viewB = await rig.get.execute({ userId: USER_B, now: at(0) });
    expect(viewB).toEqual(viewA);
  });

  it('rejects users without a home', async () => {
    const rig = setup();
    await expect(rig.get.execute({ userId: 'nobody', now: at(0) })).rejects.toThrow(
      'Home not found',
    );
    await expect(
      rig.setShow.execute({ userId: 'nobody', platform: 'Prime', title: 'X', now: at(0) }),
    ).rejects.toThrow('Home not found');
  });
});

describe('SetWatchShow', () => {
  it('trims the title and shares platform/title with both phones', async () => {
    const rig = setup();
    const view = await rig.setShow.execute({
      userId: USER_A,
      platform: 'YouTube',
      title: '  Dune: Part Two  ',
      now: at(0),
    });
    expect(view.platform).toBe('YouTube');
    expect(view.title).toBe('Dune: Part Two');

    const partnerView = await rig.get.execute({ userId: USER_B, now: at(1) });
    expect(partnerView.platform).toBe('YouTube');
    expect(partnerView.title).toBe('Dune: Part Two');

    expect(rig.sent).toHaveLength(2);
    expect(rig.sent.map((entry) => entry.userId).sort()).toEqual([USER_A, USER_B]);
    expect(rig.sent.every((entry) => entry.event === WATCH_PARTY_UPDATE_EVENT)).toBe(true);
  });

  it('allows an empty title', async () => {
    const rig = setup();
    const view = await rig.setShow.execute({
      userId: USER_B,
      platform: 'Prime',
      title: '   ',
      now: at(0),
    });
    expect(view.platform).toBe('Prime');
    expect(view.title).toBe('');
  });

  it('rejects unknown platforms and overlong titles', async () => {
    const rig = setup();
    await expect(
      rig.setShow.execute({ userId: USER_A, platform: 'Disney+', title: 'X', now: at(0) }),
    ).rejects.toMatchObject({ code: 'INVALID_WATCH_PLATFORM' });
    await expect(
      rig.setShow.execute({
        userId: USER_A,
        platform: 'Prime',
        title: 'x'.repeat(121),
        now: at(0),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_WATCH_TITLE' });
  });
});

describe('SetWatchReady', () => {
  it('tracks each member independently and viewer-relative', async () => {
    const rig = setup();
    await rig.setReady.execute({ userId: USER_A, ready: true, now: at(0) });

    const viewA = await rig.get.execute({ userId: USER_A, now: at(1) });
    expect(viewA.youReady).toBe(true);
    expect(viewA.partnerReady).toBe(false);

    const viewB = await rig.get.execute({ userId: USER_B, now: at(1) });
    expect(viewB.youReady).toBe(false);
    expect(viewB.partnerReady).toBe(true);

    await rig.setReady.execute({ userId: USER_A, ready: false, now: at(2) });
    const cleared = await rig.get.execute({ userId: USER_A, now: at(3) });
    expect(cleared.youReady).toBe(false);
  });
});

describe('StartWatchCountdown', () => {
  it('needs both partners ready', async () => {
    const rig = setup();
    await rig.setReady.execute({ userId: USER_A, ready: true, now: at(0) });
    await expect(rig.start.execute({ userId: USER_A, now: at(1) })).rejects.toThrow(
      'Both partners need to be ready',
    );
    const view = await rig.get.execute({ userId: USER_B, now: at(2) });
    expect(view.phase).toBe('idle');
    expect(view.startsAt).toBeNull();
  });

  it('stamps the shared start time and derives playing once it passes', async () => {
    const rig = setup();
    await bothReady(rig);
    const started = await rig.start.execute({ userId: USER_B, now: at(10) });
    expect(started.phase).toBe('counting');
    expect(started.startsAt).toBe(at(13).toISOString());

    const partnerView = await rig.get.execute({ userId: USER_A, now: at(11) });
    expect(partnerView.phase).toBe('counting');
    expect(partnerView.startsAt).toBe(at(13).toISOString());

    const playing = await rig.get.execute({ userId: USER_A, now: at(14) });
    expect(playing.phase).toBe('playing');
    expect(playing.startsAt).toBe(at(13).toISOString());

    expect(rig.sent.at(-1)?.event).toBe(WATCH_PARTY_UPDATE_EVENT);
    expect(rig.sent.at(-1)?.view.phase).toBe('counting');
  });

  it('locks show edits, ready toggles, and re-starts while counting or playing', async () => {
    const rig = setup();
    await bothReady(rig);
    await rig.start.execute({ userId: USER_A, now: at(10) });

    await expect(
      rig.setShow.execute({ userId: USER_A, platform: 'Prime', title: 'Y', now: at(11) }),
    ).rejects.toThrow('Reset the watch party before changing the show');
    await expect(
      rig.setReady.execute({ userId: USER_B, ready: false, now: at(11) }),
    ).rejects.toThrow('Ready state is locked');
    await expect(rig.start.execute({ userId: USER_B, now: at(11) })).rejects.toThrow(
      'already started',
    );
    await expect(
      rig.setShow.execute({ userId: USER_A, platform: 'Prime', title: 'Y', now: at(20) }),
    ).rejects.toThrow('Reset the watch party before changing the show');
  });
});

describe('ResetWatchParty', () => {
  it('returns to idle, clears the start time, and keeps ready flags for a replay', async () => {
    const rig = setup();
    await bothReady(rig);
    await rig.start.execute({ userId: USER_A, now: at(10) });

    const reset = await rig.reset.execute({ userId: USER_B, now: at(20) });
    expect(reset.phase).toBe('idle');
    expect(reset.startsAt).toBeNull();
    expect(reset.youReady).toBe(true);
    expect(reset.partnerReady).toBe(true);

    const restarted = await rig.start.execute({ userId: USER_A, now: at(21) });
    expect(restarted.phase).toBe('counting');
    expect(restarted.startsAt).toBe(at(24).toISOString());
  });

  it('is harmless from the idle state', async () => {
    const rig = setup();
    const view = await rig.reset.execute({ userId: USER_A, now: at(0) });
    expect(view.phase).toBe('idle');
    expect(view.startsAt).toBeNull();
  });
});
