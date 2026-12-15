import { NotFoundError } from '@/shared/errors/app-error';
import {
  assertValidCoordinates,
  distanceKmBetween,
  LOCATION_RULES,
  needsGeocode,
  shouldStoreLocation,
} from '@/modules/couples/domain/location';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import { partnerIdOf, type HomeRecord } from '@/modules/couples/domain/types';
import type { PresenceReader, RealtimePublisher } from '@/modules/vinyl/application/ports';

export const DISTANCE_UPDATE_EVENT = 'partner:distance:update';

/** Coordinates in, city name out. Implementations never throw — a failed lookup keeps the last city. */
export interface LocationGeocoder {
  reverseCity(latitude: number, longitude: number): Promise<string | null>;
}

/**
 * One member's view of the shared distance. `partner*` fields always describe
 * the other member of the home, so each phone receives its own payload.
 */
export interface DistanceView {
  sharing: boolean;
  partnerSharing: boolean;
  distanceKm: number | null;
  partnerCity: string | null;
  ownCity: string | null;
  lastUpdatedAt: string | null;
  isPartnerOnline: boolean;
  serverTime: number;
}

export type UpdateLocationResult = DistanceView & {
  stored: boolean;
  reason: 'accuracy' | 'unchanged' | null;
};

function broadcastViews(
  publisher: RealtimePublisher,
  views: ReadonlyMap<string, DistanceView>,
): void {
  for (const [memberId, view] of views) {
    publisher.toUser(memberId, DISTANCE_UPDATE_EVENT, view);
  }
}

/** Builds the viewer-relative distance views for a home and pushes them to each member. */
export class LocationViews {
  constructor(
    private readonly dependencies: {
      locations: LocationRepository;
      couples: CoupleRepository;
      presence: PresenceReader;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<DistanceView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? this.emptyView(now);
  }

  async viewsForHome(home: HomeRecord, now: Date): Promise<Map<string, DistanceView>> {
    const { locations, presence } = this.dependencies;
    const rows = await locations.findByHomeId(home.id);
    const byUser = new Map(rows.map(row => [row.userId, row]));
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = await Promise.all(
      members.map(async (memberId): Promise<readonly [string, DistanceView]> => {
        const partnerId = partnerIdOf(home, memberId);
        const mine = byUser.get(memberId);
        const partner = partnerId ? byUser.get(partnerId) : undefined;
        const view: DistanceView = {
          sharing: Boolean(mine),
          partnerSharing: Boolean(partner),
          distanceKm:
            mine && partner ? distanceKmBetween(mine, partner) : null,
          partnerCity: partner?.cityName ?? null,
          ownCity: mine?.cityName ?? null,
          lastUpdatedAt: partner ? partner.updatedAt.toISOString() : null,
          isPartnerOnline: partnerId ? await presence.isOnline(partnerId) : false,
          serverTime: now.getTime(),
        };
        return [memberId, view] as const;
      }),
    );
    return new Map(entries);
  }

  private emptyView(now: Date): DistanceView {
    return {
      sharing: false,
      partnerSharing: false,
      distanceKm: null,
      partnerCity: null,
      ownCity: null,
      lastUpdatedAt: null,
      isPartnerOnline: false,
      serverTime: now.getTime(),
    };
  }
}

/**
 * Stores the sender's latest fix after checking the sharing relationship, then
 * pushes fresh distance views to both members. Inaccurate fixes and sub-noise
 * movement are acknowledged without storing or broadcasting.
 */
export class UpdateLocation {
  constructor(
    private readonly dependencies: {
      locations: LocationRepository;
      views: LocationViews;
      publisher: RealtimePublisher;
      geocoder: LocationGeocoder;
    },
  ) {}

  async execute(input: {
    userId: string;
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    now?: Date;
  }): Promise<UpdateLocationResult> {
    const now = input.now ?? new Date();
    assertValidCoordinates(input.latitude, input.longitude);
    const { locations, views, publisher, geocoder } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const accuracy =
      input.accuracyMeters !== undefined &&
      input.accuracyMeters !== null &&
      Number.isFinite(input.accuracyMeters) &&
      input.accuracyMeters >= 0
        ? input.accuracyMeters
        : null;

    if (accuracy !== null && accuracy > LOCATION_RULES.maxAccuracyMeters) {
      return { ...(await views.viewFor(input.userId, now)), stored: false, reason: 'accuracy' };
    }

    const previous = await locations.findByUserId(input.userId);
    if (!shouldStoreLocation(previous, input, now)) {
      return { ...(await views.viewFor(input.userId, now)), stored: false, reason: 'unchanged' };
    }

    let cityName = previous?.cityName ?? null;
    let geocodeLatitude = previous?.geocodeLatitude ?? null;
    let geocodeLongitude = previous?.geocodeLongitude ?? null;
    if (needsGeocode(previous, input)) {
      const city = await geocoder.reverseCity(input.latitude, input.longitude);
      if (city) {
        cityName = city;
        geocodeLatitude = input.latitude;
        geocodeLongitude = input.longitude;
      }
    }

    await locations.upsert({
      userId: input.userId,
      homeId: home.id,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyMeters: accuracy,
      cityName,
      geocodeLatitude,
      geocodeLongitude,
      updatedAt: now,
    });

    const memberViews = await views.viewsForHome(home, now);
    broadcastViews(publisher, memberViews);
    const view = memberViews.get(input.userId) ?? (await views.viewFor(input.userId, now));
    return { ...view, stored: true, reason: null };
  }
}

/** Stops sharing immediately: the stored fix is deleted and both members get the fresh view. */
export class StopSharing {
  constructor(
    private readonly dependencies: {
      locations: LocationRepository;
      views: LocationViews;
      publisher: RealtimePublisher;
    },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<DistanceView> {
    const now = input.now ?? new Date();
    const { locations, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    await locations.deleteByUserId(input.userId);
    const memberViews = await views.viewsForHome(home, now);
    broadcastViews(publisher, memberViews);
    return memberViews.get(input.userId) ?? (await views.viewFor(input.userId, now));
  }
}

export class GetDistanceView {
  constructor(private readonly dependencies: { views: LocationViews }) {}

  async execute(input: { userId: string; now?: Date }): Promise<DistanceView> {
    return this.dependencies.views.viewFor(input.userId, input.now ?? new Date());
  }
}
