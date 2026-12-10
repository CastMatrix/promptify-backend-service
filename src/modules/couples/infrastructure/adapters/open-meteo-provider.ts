import type { Intensity, Phenomenon, WeatherReading } from '@/modules/couples/domain/weather';
import type { WeatherProvider } from '@/modules/couples/application/use-cases/weather';

const OPEN_METEO_TIMEOUT_MS = 5000;

interface OpenMeteoResponse {
  timezone?: unknown;
  utc_offset_seconds?: unknown;
  current?: {
    time?: unknown;
    temperature_2m?: unknown;
    relative_humidity_2m?: unknown;
    apparent_temperature?: unknown;
    weather_code?: unknown;
    wind_speed_10m?: unknown;
    precipitation?: unknown;
    is_day?: unknown;
  };
  daily?: {
    time?: unknown;
    sunrise?: unknown;
    sunset?: unknown;
  };
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** Converts an Open-Meteo local wall time ("2026-12-10T06:12") to an instant using the response offset. */
function wallTimeToDate(wall: string, offsetSeconds: number): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wall);
  if (!match) {
    return null;
  }
  const [, year, month, day, hour, minute] = match;
  if (!year || !month || !day || !hour || !minute) {
    return null;
  }
  const asUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  return new Date(asUtc - offsetSeconds * 1000);
}

export interface WmoPhenomenon {
  phenomenon: Phenomenon;
  intensity: Intensity;
}

/**
 * The adapter's private vocabulary table: WMO weather codes onto canonical
 * phenomena. This is the ONLY place Open-Meteo codes are understood — a
 * different provider ships its own table with the same output shape.
 * Intensity is meaningful only for rain/snow families; elsewhere it is 1.
 */
export function phenomenonForWmo(code: number): WmoPhenomenon {
  switch (code) {
    case 0:
      return { phenomenon: 'clear', intensity: 1 };
    case 1:
      return { phenomenon: 'mostly-clear', intensity: 1 };
    case 2:
      return { phenomenon: 'partly-cloudy', intensity: 1 };
    case 3:
      return { phenomenon: 'cloudy', intensity: 1 };
    case 45:
      return { phenomenon: 'fog', intensity: 1 };
    case 48:
      return { phenomenon: 'freezing-fog', intensity: 1 };
    case 51:
      return { phenomenon: 'drizzle', intensity: 0 };
    case 53:
      return { phenomenon: 'drizzle', intensity: 1 };
    case 55:
      return { phenomenon: 'drizzle', intensity: 2 };
    case 56:
      return { phenomenon: 'freezing-drizzle', intensity: 0 };
    case 57:
      return { phenomenon: 'freezing-drizzle', intensity: 1 };
    case 61:
      return { phenomenon: 'rain', intensity: 0 };
    case 63:
      return { phenomenon: 'rain', intensity: 1 };
    case 65:
      return { phenomenon: 'rain', intensity: 2 };
    case 66:
      return { phenomenon: 'freezing-rain', intensity: 1 };
    case 67:
      return { phenomenon: 'freezing-rain', intensity: 2 };
    case 71:
    case 77:
      return { phenomenon: 'snow', intensity: 0 };
    case 73:
      return { phenomenon: 'snow', intensity: 1 };
    case 75:
      return { phenomenon: 'snow', intensity: 2 };
    case 80:
      return { phenomenon: 'rain-showers', intensity: 0 };
    case 81:
      return { phenomenon: 'rain-showers', intensity: 1 };
    case 82:
      return { phenomenon: 'rain-showers', intensity: 2 };
    case 85:
      return { phenomenon: 'snow-showers', intensity: 0 };
    case 86:
      return { phenomenon: 'snow-showers', intensity: 2 };
    case 95:
      return { phenomenon: 'thunderstorm', intensity: 1 };
    case 96:
      return { phenomenon: 'thunderstorm-hail', intensity: 1 };
    case 99:
      return { phenomenon: 'thunderstorm-hail', intensity: 2 };
    default:
      return { phenomenon: 'clear', intensity: 1 };
  }
}

/**
 * When the provider reports a precipitation rate, it refines the code's
 * built-in intensity for the rain/snow families (mm, water equivalent).
 */
function intensityFromPrecipitation(
  phenomenon: Phenomenon,
  fallback: Intensity,
  precipMm: number | null,
): Intensity {
  if (precipMm === null) {
    return fallback;
  }
  if (phenomenon === 'rain' || phenomenon === 'rain-showers') {
    return precipMm < 2.5 ? 0 : precipMm < 10 ? 1 : 2;
  }
  if (phenomenon === 'snow' || phenomenon === 'snow-showers') {
    return precipMm < 1 ? 0 : precipMm < 5 ? 1 : 2;
  }
  return fallback;
}

/**
 * Live weather from Open-Meteo (free, no API key). Throws on any network or
 * shape problem — the caller translates that into an "unavailable" view so
 * the app keeps its fallback sky instead of breaking. Open-Meteo current
 * conditions carry no severe-weather alerts, so alert-driven scenes
 * (flood, tornado) stay reachable only through alert-capable providers.
 */
export class OpenMeteoWeatherProvider implements WeatherProvider {
  async fetchCurrent(latitude: number, longitude: number): Promise<WeatherReading> {
    const url =
      'https://api.open-meteo.com/v1/forecast' +
      `?latitude=${latitude}&longitude=${longitude}` +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation,is_day' +
      '&daily=sunrise,sunset&timezone=auto&forecast_days=2';
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(OPEN_METEO_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo responded ${response.status}`);
    }
    const payload = (await response.json()) as OpenMeteoResponse;
    const current = payload.current;
    const temperatureC = finiteNumber(current?.temperature_2m);
    const weatherCode = finiteNumber(current?.weather_code);
    if (!current || temperatureC === null || weatherCode === null) {
      throw new Error('Open-Meteo payload missing current conditions');
    }

    const offsetSeconds = finiteNumber(payload.utc_offset_seconds) ?? 0;
    const timezone = typeof payload.timezone === 'string' ? payload.timezone : null;
    const dailyTimes = stringArray(payload.daily?.time);
    const sunrises = stringArray(payload.daily?.sunrise);
    const sunsets = stringArray(payload.daily?.sunset);
    const currentDay = typeof current.time === 'string' ? current.time.slice(0, 10) : '';
    const todayIndex = Math.max(
      0,
      dailyTimes.findIndex((day) => day === currentDay),
    );
    const sunriseWall = sunrises[todayIndex] ?? null;
    const sunsetWall = sunsets[todayIndex] ?? null;

    const mapped = phenomenonForWmo(weatherCode);
    const intensity = intensityFromPrecipitation(
      mapped.phenomenon,
      mapped.intensity,
      finiteNumber(current.precipitation),
    );

    return {
      temperatureC,
      feelsLikeC: finiteNumber(current.apparent_temperature),
      humidityPercent: finiteNumber(current.relative_humidity_2m),
      windKph: finiteNumber(current.wind_speed_10m) ?? 0,
      phenomenon: mapped.phenomenon,
      intensity,
      isDay: finiteNumber(current.is_day) === 1,
      sunriseAt: sunriseWall ? wallTimeToDate(sunriseWall, offsetSeconds) : null,
      sunsetAt: sunsetWall ? wallTimeToDate(sunsetWall, offsetSeconds) : null,
      timezone,
    };
  }
}
