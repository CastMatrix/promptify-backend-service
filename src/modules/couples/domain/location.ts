import { DomainException } from '@/shared/domain/domain-exception';

/** One user's latest shared position. Only the newest fix is kept, never a history. */
export interface UserLocationRecord {
  userId: string;
  homeId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  cityName: string | null;
  /** Coordinates the city was reverse-geocoded from, so re-geocoding only happens after real travel. */
  geocodeLatitude: number | null;
  geocodeLongitude: number | null;
  updatedAt: Date;
}

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export const LOCATION_RULES = {
  /** Fixes worse than this are ignored: indoor/coarse guesses would make the distance jump around. */
  maxAccuracyMeters: 500,
  /** Movement below this is GPS noise, not travel — it does not refresh the distance. */
  minMoveMeters: 25,
  /** A stationary phone still checks in this often so "last updated" stays honest. */
  heartbeatMs: 10 * 60_000,
  /** Re-run the city lookup only after travelling at least this far from the last lookup. */
  geocodeMoveMeters: 10_000,
} as const;

export function assertValidCoordinates(latitude: unknown, longitude: unknown): void {
  const valid =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;
  if (!valid) {
    throw new DomainException(
      'INVALID_COORDINATES',
      'Latitude must be between -90 and 90 and longitude between -180 and 180',
    );
  }
}

const EARTH_RADIUS_METERS = 6_371_000;

export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distance in kilometres, rounded to one decimal — the precision the UI shows. */
export function distanceKmBetween(a: Coordinate, b: Coordinate): number {
  return Math.round((haversineMeters(a, b) / 1000) * 10) / 10;
}

/**
 * Whether a new fix should replace the stored one. First fix always counts,
 * real movement counts, and a stationary phone counts once per heartbeat so
 * tiny GPS fluctuations never broadcast a jittering distance.
 */
export function shouldStoreLocation(
  previous: UserLocationRecord | null,
  next: Coordinate,
  now: Date,
): boolean {
  if (!previous) {
    return true;
  }
  if (haversineMeters(previous, next) >= LOCATION_RULES.minMoveMeters) {
    return true;
  }
  return now.getTime() - previous.updatedAt.getTime() >= LOCATION_RULES.heartbeatMs;
}

/** The city lookup runs once per stay: at the first fix and after travelling far from it. */
export function needsGeocode(previous: UserLocationRecord | null, next: Coordinate): boolean {
  if (!previous || !previous.cityName || previous.geocodeLatitude === null) {
    return true;
  }
  if (previous.geocodeLongitude === null) {
    return true;
  }
  const moved = haversineMeters(
    { latitude: previous.geocodeLatitude, longitude: previous.geocodeLongitude },
    next,
  );
  return moved >= LOCATION_RULES.geocodeMoveMeters;
}
