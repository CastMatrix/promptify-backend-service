import type { LocationGeocoder } from '@/modules/couples/application/use-cases/location';

const NOMINATIM_TIMEOUT_MS = 3000;

/**
 * OpenStreetMap Nominatim reverse geocoding: coordinates in, city name out.
 * The usage policy asks for a identifying User-Agent and at most one request
 * per second; callers only invoke this after real travel, so both hold easily.
 * Any failure (offline, timeout, odd payload) resolves to null — the caller
 * keeps the previous city and the update itself never fails for geocoding.
 */
export class NominatimGeocoder implements LocationGeocoder {
  constructor(
    private readonly dependencies: { userAgent: string },
  ) {}

  async reverseCity(latitude: number, longitude: number): Promise<string | null> {
    try {
      const url =
        'https://nominatim.openstreetmap.org/reverse?format=jsonv2' +
        `&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`;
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
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== 'object') {
        return null;
      }
      const address = (payload as { address?: unknown }).address;
      if (!address || typeof address !== 'object') {
        return null;
      }
      const record = address as Record<string, unknown>;
      for (const key of ['city', 'town', 'village', 'municipality', 'county']) {
        const value = record[key];
        if (typeof value === 'string' && value.trim().length > 0) {
          return value.trim();
        }
      }
      return null;
    } catch {
      return null;
    }
  }
}
