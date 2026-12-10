import {
  distanceKmBetween,
  haversineMeters,
  shouldStoreLocation,
  type UserLocationRecord,
} from '@/modules/couples/domain/location';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  GetDistanceView,
  LocationViews,
  StopSharing,
  UpdateLocation,
} from '@/modules/couples/application/use-cases/location';
import { DomainException } from '@/shared/domain/domain-exception';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

class FakeLocations implements LocationRepository {
  readonly rows = new Map<string, UserLocationRecord>();

  async findByUserId(userId: string): Promise<UserLocationRecord | null> {
    return this.rows.get(userId) ?? null;
  }

  async findByHomeId(homeId: string): Promise<UserLocationRecord[]> {
    return [...this.rows.values()].filter((row) => row.homeId === homeId);
  }

  async upsert(record: UserLocationRecord): Promise<void> {
    this.rows.set(record.userId, record);
  }

  async deleteByUserId(userId: string): Promise<void> {
    this.rows.delete(userId);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    for (const [userId, row] of this.rows) {
      if (row.homeId === homeId) {
        this.rows.delete(userId);
      }
    }
  }
}

function fakeCouples(): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      userId === USER_A || userId === USER_B ? home : null,
  } as unknown as CoupleRepository;
}

interface SentMessage {
  userId: string;
  event: string;
  payload: unknown;
}

function setup(online: ReadonlySet<string> = new Set([USER_A, USER_B])) {
  const locations = new FakeLocations();
  const sent: SentMessage[] = [];
  const publisher = {
    toHome: () => undefined,
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, payload });
    },
  };
  const presence = { isOnline: async (userId: string) => online.has(userId) };
  const views = new LocationViews({ locations, couples: fakeCouples(), presence });
  let geocodeCalls = 0;
  const geocoder = {
    reverseCity: async (latitude: number) => {
      geocodeCalls += 1;
      return latitude > 13 ? 'Chennai' : 'Bengaluru';
    },
  };
  return {
    locations,
    sent,
    views,
    update: new UpdateLocation({ locations, views, publisher, geocoder }),
    stop: new StopSharing({ locations, views, publisher }),
    view: new GetDistanceView({ views }),
    geocodeCalls: () => geocodeCalls,
  };
}

describe('haversine distance', () => {
  it('measures one degree of longitude at the equator', () => {
    const meters = haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
    expect(meters).toBeGreaterThan(111_000);
    expect(meters).toBeLessThan(111_400);
    expect(distanceKmBetween({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBe(
      111.2,
    );
  });

  it('is zero for the same point', () => {
    expect(
      haversineMeters(
        { latitude: 12.9716, longitude: 77.5946 },
        { latitude: 12.9716, longitude: 77.5946 },
      ),
    ).toBe(0);
  });
});

describe('shouldStoreLocation', () => {
  const previous: UserLocationRecord = {
    userId: USER_A,
    homeId: HOME_ID,
    latitude: 12.9716,
    longitude: 77.5946,
    accuracyMeters: 15,
    cityName: 'Bengaluru',
    geocodeLatitude: 12.9716,
    geocodeLongitude: 77.5946,
    updatedAt: new Date('2026-12-10T10:30:00Z'),
  };

  it('accepts the first fix, real movement, and heartbeats — nothing else', () => {
    const soon = new Date('2026-12-10T10:31:00Z');
    expect(shouldStoreLocation(null, previous, soon)).toBe(true);
    // ~11 m away after one minute: GPS noise.
    expect(shouldStoreLocation(previous, { latitude: 12.9717, longitude: 77.5946 }, soon)).toBe(
      false,
    );
    // ~1.1 km away: real travel.
    expect(shouldStoreLocation(previous, { latitude: 12.9816, longitude: 77.5946 }, soon)).toBe(
      true,
    );
    // Same spot after the heartbeat window: fresh timestamp still counts.
    expect(
      shouldStoreLocation(
        previous,
        { latitude: 12.9717, longitude: 77.5946 },
        new Date('2026-12-10T10:45:00Z'),
      ),
    ).toBe(true);
  });
});

describe('UpdateLocation', () => {
  it('stores the first fix, geocodes the city, and answers a viewer-relative view', async () => {
    const ctx = setup();
    const result = await ctx.update.execute({
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      accuracyMeters: 15,
      now: new Date('2026-12-10T10:30:00Z'),
    });
    expect(result.stored).toBe(true);
    expect(result.sharing).toBe(true);
    expect(result.partnerSharing).toBe(false);
    expect(result.distanceKm).toBeNull();
    expect(ctx.geocodeCalls()).toBe(1);
    expect(ctx.locations.rows.get(USER_A)?.cityName).toBe('Bengaluru');
    // Both members receive a push (the partner's socket may be offline; Socket.IO drops it).
    expect(ctx.sent.map((message) => message.userId).sort()).toEqual([USER_A, USER_B]);
    expect(ctx.sent[0]?.event).toBe('partner:distance:update');
  });

  it('computes the distance once both partners share', async () => {
    const ctx = setup();
    await ctx.update.execute({
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      accuracyMeters: 15,
    });
    const resultB = await ctx.update.execute({
      userId: USER_B,
      latitude: 13.0827,
      longitude: 80.2707,
      accuracyMeters: 20,
    });
    // Bengaluru to Chennai is roughly 290 km by road; straight-line is ~290 km too.
    expect(resultB.distanceKm).not.toBeNull();
    expect(resultB.distanceKm ?? 0).toBeGreaterThan(280);
    expect(resultB.distanceKm ?? 0).toBeLessThan(310);
    expect(resultB.partnerCity).toBe('Bengaluru');

    const viewA = await ctx.view.execute({ userId: USER_A });
    expect(viewA.partnerCity).toBe('Chennai');
    expect(viewA.distanceKm).toBe(resultB.distanceKm);
    expect(viewA.isPartnerOnline).toBe(true);
  });

  it('ignores inaccurate fixes without storing or broadcasting', async () => {
    const ctx = setup();
    const result = await ctx.update.execute({
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      accuracyMeters: 800,
    });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('accuracy');
    expect(ctx.locations.rows.size).toBe(0);
    expect(ctx.sent).toHaveLength(0);
    expect(ctx.geocodeCalls()).toBe(0);
  });

  it('ignores tiny fluctuations but accepts the heartbeat', async () => {
    const ctx = setup();
    const t0 = new Date('2026-12-10T10:30:00Z');
    await ctx.update.execute({
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      accuracyMeters: 10,
      now: t0,
    });
    const jitter = await ctx.update.execute({
      userId: USER_A,
      latitude: 12.97165,
      longitude: 77.59465,
      accuracyMeters: 10,
      now: new Date('2026-12-10T10:31:00Z'),
    });
    expect(jitter.stored).toBe(false);
    expect(jitter.reason).toBe('unchanged');
    expect(ctx.locations.rows.get(USER_A)?.updatedAt).toEqual(t0);

    const heartbeat = await ctx.update.execute({
      userId: USER_A,
      latitude: 12.97165,
      longitude: 77.59465,
      accuracyMeters: 10,
      now: new Date('2026-12-10T10:45:00Z'),
    });
    expect(heartbeat.stored).toBe(true);
    // Staying in the same neighbourhood must not re-run the city lookup.
    expect(ctx.geocodeCalls()).toBe(1);
  });

  it('rejects out-of-range coordinates', async () => {
    const ctx = setup();
    await expect(
      ctx.update.execute({ userId: USER_A, latitude: 91, longitude: 77.5946 }),
    ).rejects.toBeInstanceOf(DomainException);
    expect(ctx.locations.rows.size).toBe(0);
  });
});

describe('StopSharing', () => {
  it('deletes the fix immediately and clears the distance for both members', async () => {
    const ctx = setup();
    await ctx.update.execute({
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      accuracyMeters: 15,
    });
    await ctx.update.execute({
      userId: USER_B,
      latitude: 13.0827,
      longitude: 80.2707,
      accuracyMeters: 20,
    });
    ctx.sent.length = 0;

    const viewA = await ctx.stop.execute({ userId: USER_A });
    expect(viewA.sharing).toBe(false);
    expect(viewA.distanceKm).toBeNull();
    expect(ctx.locations.rows.has(USER_A)).toBe(false);

    const viewB = await ctx.view.execute({ userId: USER_B });
    expect(viewB.partnerSharing).toBe(false);
    expect(viewB.distanceKm).toBeNull();
    expect(viewB.partnerCity).toBeNull();
    expect(ctx.sent.map((message) => message.userId).sort()).toEqual([USER_A, USER_B]);
  });
});
