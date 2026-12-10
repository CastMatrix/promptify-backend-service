/**
 * Provider-agnostic weather vocabulary.
 *
 * Providers (Open-Meteo today, any service tomorrow) are thin adapters that
 * translate their own payloads into a canonical `WeatherReading`:
 * a `Phenomenon`, an `Intensity`, measurements, and day/night. This module
 * turns that reading into the one `SkyConditionId` the app draws, applying
 * only universal rules (sunrise/sunset windows, strong wind, temperature
 * extremes, flood alerts). Adding a provider never changes this file or
 * the mobile renderer — only a new adapter with its own code table.
 *
 * `SkyConditionId` mirrors the mobile catalog in
 * `src/features/couple/model/skyCondition.ts` exactly.
 */
export type SkyConditionId =
  // Clear sky group
  | 'clear-day'
  | 'clear-night'
  | 'mostly-clear-day'
  | 'mostly-clear-night'
  // Cloudy group
  | 'partly-cloudy-day'
  | 'partly-cloudy-night'
  | 'mostly-cloudy-day'
  | 'mostly-cloudy-night'
  | 'cloudy-day'
  | 'cloudy-night'
  | 'overcast-day'
  | 'overcast-night'
  // Rain group
  | 'drizzle'
  | 'freezing-drizzle'
  | 'light-rain'
  | 'rain'
  | 'heavy-rain'
  | 'freezing-rain'
  | 'rain-showers'
  | 'heavy-rain-showers'
  // Thunderstorm group
  | 'thunderstorm'
  | 'thunderstorm-rain'
  | 'heavy-thunderstorm'
  | 'thunderstorm-hail'
  | 'lightning'
  // Snow group
  | 'light-snow'
  | 'snow'
  | 'heavy-snow'
  | 'snow-showers'
  | 'sleet'
  | 'ice-pellets'
  | 'blowing-snow'
  | 'hail'
  // Atmospheric group
  | 'fog'
  | 'freezing-fog'
  | 'mist'
  | 'haze'
  | 'windy'
  | 'dust-storm'
  | 'sandstorm'
  | 'smoke'
  // Extreme group
  | 'tornado'
  | 'tropical-storm'
  | 'cyclone'
  | 'hurricane'
  | 'flood'
  | 'extreme-heat'
  | 'extreme-cold'
  // Sun-path moments
  | 'sunrise'
  | 'sunset';

/**
 * Canonical phenomena an adapter reports. Deliberately free of any
 * provider's codes: each adapter owns the table that maps its native
 * codes onto this vocabulary.
 */
export type Phenomenon =
  | 'clear'
  | 'mostly-clear'
  | 'partly-cloudy'
  | 'mostly-cloudy'
  | 'cloudy'
  | 'overcast'
  | 'drizzle'
  | 'freezing-drizzle'
  | 'rain'
  | 'freezing-rain'
  | 'rain-showers'
  | 'thunderstorm'
  | 'thunderstorm-rain'
  | 'heavy-thunderstorm'
  | 'thunderstorm-hail'
  | 'lightning'
  | 'snow'
  | 'snow-showers'
  | 'sleet'
  | 'ice-pellets'
  | 'blowing-snow'
  | 'hail'
  | 'fog'
  | 'freezing-fog'
  | 'mist'
  | 'haze'
  | 'dust-storm'
  | 'sandstorm'
  | 'smoke'
  | 'tornado'
  | 'tropical-storm'
  | 'cyclone'
  | 'hurricane'
  | 'flood';

/** 0 = light, 1 = moderate, 2 = heavy. Providers without a native scale derive it from precipitation rates. */
export type Intensity = 0 | 1 | 2;

/** A provider's normalized reading for one coordinate pair. */
export interface WeatherReading {
  temperatureC: number;
  feelsLikeC: number | null;
  humidityPercent: number | null;
  windKph: number;
  phenomenon: Phenomenon;
  intensity: Intensity;
  isDay: boolean;
  sunriseAt: Date | null;
  sunsetAt: Date | null;
  timezone: string | null;
  /**
   * Severe-weather alert keys from alert-capable providers (e.g. 'flood').
   * Optional: providers without alerts simply omit it and those scenes
   * stay reachable through phenomena or previews only.
   */
  alerts?: readonly string[];
}

const SUNRISE_WINDOW = 0.1;
const SUNSET_WINDOW = 0.9;
export const WINDY_KPH = 30;
export const EXTREME_HEAT_C = 45;
export const EXTREME_COLD_C = -20;

/** Phenomena calm enough to show the sunrise/sunset sun-path scenes. */
const CLEARISH: ReadonlySet<Phenomenon> = new Set(['clear', 'mostly-clear', 'partly-cloudy']);

/** Phenomena a strong wind can turn into the plain windy scene. */
const WIND_OVERRIDABLE: ReadonlySet<Phenomenon> = new Set([
  'clear',
  'mostly-clear',
  'partly-cloudy',
  'mostly-cloudy',
  'cloudy',
  'overcast',
]);

/** Phenomena temperature extremes never replace (the storm itself is the story). */
const SEVERE: ReadonlySet<Phenomenon> = new Set([
  'thunderstorm',
  'thunderstorm-rain',
  'heavy-thunderstorm',
  'thunderstorm-hail',
  'tornado',
  'tropical-storm',
  'cyclone',
  'hurricane',
  'flood',
  'dust-storm',
  'sandstorm',
  'smoke',
]);

/** 0 at sunrise, 1 at sunset, null outside daylight (or when times are unknown). */
export function sunProgressAt(
  sunriseAt: Date | null,
  sunsetAt: Date | null,
  now: Date,
): number | null {
  if (!sunriseAt || !sunsetAt) {
    return null;
  }
  const start = sunriseAt.getTime();
  const end = sunsetAt.getTime();
  const at = now.getTime();
  if (end <= start || at < start || at > end) {
    return null;
  }
  return (at - start) / (end - start);
}

/**
 * Turns a canonical reading into the scene to draw. Rule order matters:
 * flood alerts and tornadoes always win, then the sun-path moments,
 * temperature extremes, strong wind, and finally the phenomenon itself.
 */
export function resolveCondition(reading: WeatherReading, now: Date): SkyConditionId {
  const phenomenon = reading.phenomenon;

  if (phenomenon === 'flood' || reading.alerts?.includes('flood')) {
    return 'flood';
  }

  const progress = sunProgressAt(reading.sunriseAt, reading.sunsetAt, now);
  if (reading.isDay && progress !== null && CLEARISH.has(phenomenon)) {
    if (progress <= SUNRISE_WINDOW) {
      return 'sunrise';
    }
    if (progress >= SUNSET_WINDOW) {
      return 'sunset';
    }
  }

  if (!SEVERE.has(phenomenon)) {
    if (reading.temperatureC >= EXTREME_HEAT_C) {
      return 'extreme-heat';
    }
    if (reading.temperatureC <= EXTREME_COLD_C) {
      return 'extreme-cold';
    }
  }

  if (reading.windKph >= WINDY_KPH && WIND_OVERRIDABLE.has(phenomenon)) {
    return 'windy';
  }

  const day = reading.isDay;
  switch (phenomenon) {
    case 'clear':
      return day ? 'clear-day' : 'clear-night';
    case 'mostly-clear':
      return day ? 'mostly-clear-day' : 'mostly-clear-night';
    case 'partly-cloudy':
      return day ? 'partly-cloudy-day' : 'partly-cloudy-night';
    case 'mostly-cloudy':
      return day ? 'mostly-cloudy-day' : 'mostly-cloudy-night';
    case 'cloudy':
      return day ? 'cloudy-day' : 'cloudy-night';
    case 'overcast':
      return day ? 'overcast-day' : 'overcast-night';
    case 'drizzle':
    case 'freezing-drizzle':
    case 'freezing-rain':
    case 'thunderstorm':
    case 'thunderstorm-rain':
    case 'heavy-thunderstorm':
    case 'thunderstorm-hail':
    case 'lightning':
    case 'snow-showers':
    case 'sleet':
    case 'ice-pellets':
    case 'blowing-snow':
    case 'hail':
    case 'fog':
    case 'freezing-fog':
    case 'mist':
    case 'haze':
    case 'dust-storm':
    case 'sandstorm':
    case 'smoke':
    case 'tornado':
    case 'tropical-storm':
    case 'cyclone':
    case 'hurricane':
      return phenomenon;
    case 'rain':
      return reading.intensity >= 2
        ? 'heavy-rain'
        : reading.intensity === 1
          ? 'rain'
          : 'light-rain';
    case 'rain-showers':
      return reading.intensity >= 2 ? 'heavy-rain-showers' : 'rain-showers';
    case 'snow':
      return reading.intensity >= 2
        ? 'heavy-snow'
        : reading.intensity === 1
          ? 'snow'
          : 'light-snow';
    default:
      return day ? 'clear-day' : 'clear-night';
  }
}

const SYNODIC_DAYS = 29.53058867;
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

export interface MoonInfo {
  /** 0 at new moon, 0.5 at full moon, back to 0 at the next new moon. */
  phase: number;
  /** Illuminated fraction of the disc, 0..1. */
  illumination: number;
  label: string;
}

const MOON_LABELS = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
] as const;

export function moonPhaseAt(now: Date): MoonInfo {
  const days = (now.getTime() - KNOWN_NEW_MOON_MS) / DAY_MS;
  const cycle = ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
  const phase = cycle / SYNODIC_DAYS;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const labelIndex = Math.floor(((phase + 1 / 16) % 1) * 8);
  return {
    phase,
    illumination,
    label: MOON_LABELS[labelIndex] ?? 'New Moon',
  };
}
