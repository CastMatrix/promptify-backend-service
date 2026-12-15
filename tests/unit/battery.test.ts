import {
  BATTERY_UPDATE_EVENT,
  BatteryViews,
  GetBatteryView,
  UpdateBattery,
  type BatteryView,
} from '@/modules/couples/application/use-cases/battery';
import type { BatteryRecord } from '@/modules/couples/domain/battery';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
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

function fakeBatteries(initial: BatteryRecord[] = []): BatteryRepository {
  const rows = new Map(initial.map((record) => [record.userId, record]));
  return {
    findByUserId: async (userId) => rows.get(userId) ?? null,
    findByHomeId: async (homeId) => [...rows.values()].filter((row) => row.homeId === homeId),
    upsert: async (record) => {
      rows.set(record.userId, record);
    },
    deleteByUserId: async (userId) => {
      rows.delete(userId);
    },
    deleteByHomeId: async (homeId) => {
      for (const [userId, row] of rows) {
        if (row.homeId === homeId) {
          rows.delete(userId);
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
  view: BatteryView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as BatteryView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup(initial: BatteryRecord[] = []) {
  const batteries = fakeBatteries(initial);
  const views = new BatteryViews({ batteries, couples: fakeCouples() });
  const sent: SentView[] = [];
  const update = new UpdateBattery({
    batteries,
    views,
    publisher: fakePublisher(sent),
  });
  const getView = new GetBatteryView({ views });
  return { batteries, views, update, getView, sent };
}

describe('UpdateBattery', () => {
  it("stores the caller's check-in and broadcasts viewer-relative views", async () => {
    const { update, sent } = setup();

    const share = await update.execute({
      userId: USER_A,
      level: 82,
      isCharging: true,
      now: NOW,
    });

    expect(share).toEqual({
      level: 82,
      isCharging: true,
      updatedAt: NOW.toISOString(),
    });
    expect(sent).toHaveLength(2);
    const mine = sent.find((entry) => entry.userId === USER_A);
    const theirs = sent.find((entry) => entry.userId === USER_B);
    expect(mine?.event).toBe(BATTERY_UPDATE_EVENT);
    expect(mine?.view.yours).toEqual(share);
    expect(mine?.view.partner).toBeNull();
    expect(theirs?.view.partner).toEqual(share);
    expect(theirs?.view.yours).toBeNull();
  });

  it('rejects levels outside whole percentages 0–100', async () => {
    const { update } = setup();
    await expect(
      update.execute({ userId: USER_A, level: 101, isCharging: false, now: NOW }),
    ).rejects.toThrow('between 0 and 100');
    await expect(
      update.execute({ userId: USER_A, level: -1, isCharging: false, now: NOW }),
    ).rejects.toThrow('between 0 and 100');
    await expect(
      update.execute({ userId: USER_A, level: 55.5, isCharging: false, now: NOW }),
    ).rejects.toThrow('between 0 and 100');
  });

  it('throws when the caller has no home', async () => {
    const { update } = setup();
    await expect(
      update.execute({ userId: 'nobody', level: 50, isCharging: false, now: NOW }),
    ).rejects.toThrow('Home not found');
  });
});

describe('GetBatteryView', () => {
  it('returns both members once each has reported', async () => {
    const { update, getView } = setup();
    await update.execute({ userId: USER_A, level: 82, isCharging: true, now: NOW });
    await update.execute({ userId: USER_B, level: 64, isCharging: false, now: NOW });

    const view = await getView.execute({ userId: USER_A });
    expect(view.yours?.level).toBe(82);
    expect(view.yours?.isCharging).toBe(true);
    expect(view.partner?.level).toBe(64);
    expect(view.partner?.isCharging).toBe(false);

    const partnerView = await getView.execute({ userId: USER_B });
    expect(partnerView.yours?.level).toBe(64);
    expect(partnerView.partner?.level).toBe(82);
  });

  it('is empty before anyone reports', async () => {
    const { getView } = setup();
    await expect(getView.execute({ userId: USER_A })).resolves.toEqual({
      yours: null,
      partner: null,
    });
  });
});
