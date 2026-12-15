import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import {
  moonPhaseAt,
  resolveCondition,
  sunProgressAt,
  type SkyConditionId,
  type WeatherReading,
} from '@/modules/couples/domain/weather';
import { partnerIdOf } from '@/modules/couples/domain/types';
import type { LocationViews } from '@/modules/couples/application/use-cases/location';

export type WeatherSource = 'demo' | 'open-meteo';

/** Raw current conditions for one coordinate pair. Implementations throw on failure. */
export interface WeatherProvider {
  fetchCurrent(latitude: number, longitude: number, now: Date): Promise<WeatherReading>;
}

/**
 * The partner's weather for rendering the sky. When the partner has no shared
 * fix (or the provider failed) `available` is false and the app keeps its
 * fallback scene.
 */
export interface PartnerWeatherView {
  available: boolean;
  condition: SkyConditionId | null;
  temperatureC: number | null;
  feelsLikeC: number | null;
  humidityPercent: number | null;
  windKph: number | null;
  sunriseAt: string | null;
  sunsetAt: string | null;
  timezone: string | null;
  isDay: boolean;
  sunProgress: number | null;
  moonPhase: number | null;
  moonIllumination: number | null;
  moonLabel: string | null;
  source: WeatherSource | null;
}

const CACHE_TTL_MS = 15 * 60_000;

function unavailableView(): PartnerWeatherView {
  return {
    available: false,
    condition: null,
    temperatureC: null,
    feelsLikeC: null,
    humidityPercent: null,
    windKph: null,
    sunriseAt: null,
    sunsetAt: null,
    timezone: null,
    isDay: false,
    sunProgress: null,
    moonPhase: null,
    moonIllumination: null,
    moonLabel: null,
    source: null,
  };
}

/**
 * Reads the partner's latest shared fix and resolves the sky to draw over it.
 * Results are cached per ~11 km grid cell for 15 minutes so two partners
 * watching the same sky cost one provider call.
 */
export class GetPartnerWeather {
  private readonly cache = new Map<string, { expiresAt: number; view: PartnerWeatherView }>();

  constructor(
    private readonly dependencies: {
      locations: LocationRepository;
      views: LocationViews;
      provider: WeatherProvider;
      source: WeatherSource;
    },
  ) {}

  async execute(input: {
    userId: string;
    now?: Date;
    /** Whose shared fix to read: the partner's by default, or the caller's own. */
    subject?: 'partner' | 'mine';
  }): Promise<PartnerWeatherView> {
    const now = input.now ?? new Date();
    const { locations, views, provider, source } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const subjectId =
      input.subject === 'mine' ? input.userId : partnerIdOf(home, input.userId);
    if (!subjectId) {
      return unavailableView();
    }
    const rows = await locations.findByHomeId(home.id);
    const subjectFix = rows.find((row) => row.userId === subjectId);
    if (!subjectFix) {
      return unavailableView();
    }

    const cacheKey = `${subjectFix.latitude.toFixed(1)},${subjectFix.longitude.toFixed(1)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now.getTime()) {
      return cached.view;
    }

    let reading: WeatherReading;
    try {
      reading = await provider.fetchCurrent(subjectFix.latitude, subjectFix.longitude, now);
    } catch {
      return unavailableView();
    }

    const moon = moonPhaseAt(now);
    const view: PartnerWeatherView = {
      available: true,
      condition: resolveCondition(reading, now),
      temperatureC: reading.temperatureC,
      feelsLikeC: reading.feelsLikeC,
      humidityPercent: reading.humidityPercent,
      windKph: reading.windKph,
      sunriseAt: reading.sunriseAt ? reading.sunriseAt.toISOString() : null,
      sunsetAt: reading.sunsetAt ? reading.sunsetAt.toISOString() : null,
      timezone: reading.timezone,
      isDay: reading.isDay,
      sunProgress: sunProgressAt(reading.sunriseAt, reading.sunsetAt, now),
      moonPhase: moon.phase,
      moonIllumination: moon.illumination,
      moonLabel: moon.label,
      source,
    };
    this.cache.set(cacheKey, { expiresAt: now.getTime() + CACHE_TTL_MS, view });
    return view;
  }
}
