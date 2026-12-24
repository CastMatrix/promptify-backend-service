import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { SplitSnapSessionRepository } from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  isSplitSnapWindowOpen,
  splitSnapSecondsLeft,
  type SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  GetSplitSnap,
  ResetSplitSnap,
  SplitSnapViews,
  StartSplitSnap,
  SubmitSplitSnap,
  SPLIT_SNAP_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/split-snap';
import { ConflictError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-24T10:00:00.000Z');

const FRONT_A = `vinyl/${HOME_ID}/snap-photo/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`;
const BACK_A = `vinyl/${HOME_ID}/snap-photo/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg`;
const FRONT_B = `vinyl/${HOME_ID}/snap-photo/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg`;
const BACK_B = `vinyl/${HOME_ID}/snap-photo/dddddddd-dddd-4ddd-8ddd-dddddddddddd.jpg`;
const FOREIGN = `vinyl/44444444-4444-4444-8444-444444444444/snap-photo/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.jpg`;

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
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

function makeRig(options: { home: HomeRecord | null }) {
  const sessions = new FakeSessions();
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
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
  const views = new SplitSnapViews({
    sessions,
    couples,
    resolveMediaUrl: async key => `https://media.test/${key}`,
  });
  const deps = { sessions, views, publisher };
  return {
    sessions,
    sent,
    get: new GetSplitSnap(deps),
    start: new StartSplitSnap(deps),
    submit: new SubmitSplitSnap(deps),
    reset: new ResetSplitSnap(deps),
  };
}

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('window helpers', () => {
  it('counts remaining seconds only while the window is open', () => {
    const session = {
      phase: 'open',
      windowEndsAt: at(120_000),
    } as SplitSnapSessionRecord;
    expect(isSplitSnapWindowOpen(session, NOW)).toBe(true);
    expect(splitSnapSecondsLeft(session, NOW)).toBe(120);
    expect(isSplitSnapWindowOpen(session, at(120_000))).toBe(false);
    expect(splitSnapSecondsLeft(session, at(120_000))).toBe(0);
  });
});

describe('start', () => {
  it('opens a two-minute window for both partners', async () => {
    const rig = makeRig({ home: linkedHome });
    const viewA = await rig.start.execute({ userId: USER_A, now: NOW });
    expect(viewA.phase).toBe('open');
    expect(viewA.secondsLeft).toBe(120);
    expect(viewA.startedByMe).toBe(true);
    const viewB = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(viewB.phase).toBe('open');
    expect(viewB.startedByMe).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: SPLIT_SNAP_UPDATE_EVENT }),
    );
  });

  it('refuses a second start, unlinked play, and unknown users', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await expect(rig.start.execute({ userId: USER_B, now: at(1000) })).rejects.toBeInstanceOf(
      ConflictError,
    );
    const pending = makeRig({ home: pendingHome });
    await expect(pending.start.execute({ userId: USER_A, now: NOW })).rejects.toBeInstanceOf(
      ConflictError,
    );
    await expect(rig.get.execute({ userId: USER_C, now: NOW })).rejects.toThrow(/Home not found/);
  });
});

describe('submit and reveal', () => {
  it('hides partner photos until both have posted', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    const afterA = await rig.submit.execute({
      userId: USER_A,
      frontKey: FRONT_A,
      backKey: BACK_A,
      now: at(1000),
    });
    expect(afterA.phase).toBe('open');
    expect(afterA.youSubmitted).toBe(true);
    expect(afterA.yourFrontUrl).toContain(FRONT_A);
    expect(afterA.partnerSubmitted).toBe(false);
    expect(afterA.partnerFrontUrl).toBeNull();

    const viewB = await rig.get.execute({ userId: USER_B, now: at(2000) });
    expect(viewB.partnerSubmitted).toBe(true);
    expect(viewB.partnerFrontUrl).toBeNull();
    expect(viewB.youSubmitted).toBe(false);
  });

  it('reveals both splits when the second partner posts', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({
      userId: USER_A,
      frontKey: FRONT_A,
      backKey: BACK_A,
      now: at(1000),
    });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      frontKey: FRONT_B,
      backKey: BACK_B,
      now: at(2000),
    });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.yourFrontUrl).toContain(FRONT_B);
    expect(revealed.partnerFrontUrl).toContain(FRONT_A);
    expect(revealed.partnerBackUrl).toContain(BACK_A);
    expect(revealed.roundsPlayed).toBe(1);
    expect(revealed.partnerMissed).toBe(false);

    const viewA = await rig.get.execute({ userId: USER_A, now: at(3000) });
    expect(viewA.partnerFrontUrl).toContain(FRONT_B);
  });

  it('refuses a late post, a double post, and a foreign key', async () => {
    const rig = makeRig({ home: linkedHome });
    await expect(
      rig.submit.execute({
        userId: USER_A,
        frontKey: FRONT_A,
        backKey: BACK_A,
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({
      userId: USER_A,
      frontKey: FRONT_A,
      backKey: BACK_A,
      now: at(1000),
    });
    await expect(
      rig.submit.execute({
        userId: USER_A,
        frontKey: FRONT_A,
        backKey: BACK_A,
        now: at(2000),
      }),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      rig.submit.execute({
        userId: USER_B,
        frontKey: FOREIGN,
        backKey: BACK_B,
        now: at(3000),
      }),
    ).rejects.toThrow(/uploaded for this home/);
  });

  it('reveals on fetch once the window has ended', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({
      userId: USER_A,
      frontKey: FRONT_A,
      backKey: BACK_A,
      now: at(1000),
    });
    const expired = await rig.get.execute({ userId: USER_B, now: at(120_000) });
    expect(expired.phase).toBe('revealed');
    expect(expired.partnerFrontUrl).toContain(FRONT_A);
    expect(expired.youSubmitted).toBe(false);
    expect(expired.partnerMissed).toBe(false);
    expect(expired.roundsPlayed).toBe(1);

    const viewA = await rig.get.execute({ userId: USER_A, now: at(121_000) });
    expect(viewA.partnerMissed).toBe(true);
    expect(viewA.partnerFrontUrl).toBeNull();
  });
});

describe('reset', () => {
  it('returns to idle keeping the round count', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({
      userId: USER_A,
      frontKey: FRONT_A,
      backKey: BACK_A,
      now: at(1000),
    });
    await rig.submit.execute({
      userId: USER_B,
      frontKey: FRONT_B,
      backKey: BACK_B,
      now: at(2000),
    });
    const view = await rig.reset.execute({ userId: USER_B, now: at(3000) });
    expect(view.phase).toBe('idle');
    expect(view.yourFrontUrl).toBeNull();
    expect(view.roundsPlayed).toBe(1);
  });
});
