import type { LocationGeocoder } from '@/modules/couples/application/use-cases/location';

const NOMINATIM_TIMEOUT_MS = 3000;

export interface PlaceDetails {
  latitude: number;
  longitude: number;
  placeName: string | null;
  formattedAddress: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
}

/**
 * OpenStreetMap Nominatim reverse geocoding: coordinates in, city name out.
 * The usage policy asks for a identifying User-Agent and at most one request
 * per second; callers only invoke this after real travel, so both hold easily.
 * Any failure (offline, timeout, odd payload) resolves to null — the caller
 * keeps the previous city and the update itself never fails for geocoding.
 */
export class NominatimGeocoder implements LocationGeocoder {
  private readonly cache = new Map<string, PlaceDetails | null>();
  private readonly searchCache = new Map<string, PlaceDetails[]>();

  constructor(
    private readonly dependencies: { userAgent: string },
  ) {}

  async reverseCity(latitude: number, longitude: number): Promise<string | null> {
    const place = await this.reversePlace(latitude, longitude);
    return place?.city ?? null;
  }

  async reversePlace(latitude: number, longitude: number): Promise<PlaceDetails | null> {
    const key = `r:${latitude.toFixed(4)},${longitude.toFixed(4)}`;
    if (this.cache.has(key)) {
      return this.cache.get(key) ?? null;
    }
    try {
      const url =
        'https://nominatim.openstreetmap.org/reverse?format=jsonv2' +
        `&lat=${latitude}&lon=${longitude}&zoom=16&addressdetails=1`;
      const payload = await this.read(url);
      const place = payload ? this.toPlace(payload, latitude, longitude) : null;
      this.cache.set(key, place);
      return place;
    } catch {
      return null;
    }
  }

  async searchPlaces(query: string): Promise<PlaceDetails[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }
    const key = trimmed.toLowerCase();
    const cached = this.searchCache.get(key);
    if (cached) {
      return cached;
    }
    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6' +
        `&q=${encodeURIComponent(trimmed)}`;
      const payload = await this.read(url);
      if (!Array.isArray(payload)) {
        return [];
      }
      const places = payload
        .map((item) => {
          if (!item || typeof item !== 'object') {
            return null;
          }
          const record = item as Record<string, unknown>;
          const latitude = Number(record.lat);
          const longitude = Number(record.lon);
          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return null;
          }
          return this.toPlace(record, latitude, longitude);
        })
        .filter((item): item is PlaceDetails => item !== null);
      this.searchCache.set(key, places);
      return places;
    } catch {
      return [];
    }
  }

  private async read(url: string): Promise<unknown> {
    const response = await fetch(url, {
      headers: {
        'User-Agent': this.dependencies.userAgent,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(NOMINATIM_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }
    return response.json();
  }

  private toPlace(
    payload: unknown,
    latitude: number,
    longitude: number,
  ): PlaceDetails | null {
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    const record = payload as Record<string, unknown>;
    const address =
      record.address && typeof record.address === 'object'
        ? (record.address as Record<string, unknown>)
        : {};
    const city = firstString(address, ['city', 'town', 'village', 'municipality', 'county']);
    const region = firstString(address, ['state', 'region', 'state_district']);
    const country = firstString(address, ['country']);
    const placeName =
      firstString(record, ['name']) ??
      firstString(address, ['amenity', 'tourism', 'road', 'neighbourhood', 'suburb']) ??
      city;
    const formattedAddress =
      typeof record.display_name === 'string' ? record.display_name.slice(0, 240) : null;
    return {
      latitude,
      longitude,
      placeName,
      formattedAddress,
      city,
      region,
      country,
    };
  }
}

function firstString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}
