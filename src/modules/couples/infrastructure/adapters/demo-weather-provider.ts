import type { Intensity, Phenomenon, WeatherReading } from '@/modules/couples/domain/weather';
import type { WeatherProvider } from '@/modules/couples/application/use-cases/weather';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

interface ScenarioPatch {
  phenomenon: Phenomenon;
  intensity?: Intensity;
  isDay?: boolean;
  temperatureC?: number;
  feelsLikeC?: number;
  humidityPercent?: number;
  windKph?: number;
  sunriseOffsetMs?: number;
  sunsetOffsetMs?: number;
}

interface Scenario extends Required<ScenarioPatch> {
  intensity: Intensity;
}

/**
 * One deterministic stand-in per drawable condition (demo mode only).
 * Day templates sit mid-morning by default; night templates sit after
 * sunset. Sunrise/sunset templates pull the sun times close to "now".
 * Replaced by the Open-Meteo provider when the switch flips.
 */
function scenario(patch: ScenarioPatch): Scenario {
  const isDay = patch.isDay ?? true;
  return {
    isDay,
    intensity: patch.intensity ?? 1,
    temperatureC: patch.temperatureC ?? 24,
    feelsLikeC: patch.feelsLikeC ?? patch.temperatureC ?? 24,
    humidityPercent: patch.humidityPercent ?? 60,
    windKph: patch.windKph ?? 10,
    sunriseOffsetMs: patch.sunriseOffsetMs ?? (isDay ? -4 * HOUR_MS : -12 * HOUR_MS),
    sunsetOffsetMs: patch.sunsetOffsetMs ?? (isDay ? 3.5 * HOUR_MS : -2 * HOUR_MS),
    ...patch,
  };
}

const SCENARIOS: readonly Scenario[] = [
  // Clear-sky group, day and night.
  scenario({ phenomenon: 'clear', temperatureC: 31, humidityPercent: 41, windKph: 9 }),
  scenario({
    phenomenon: 'clear',
    isDay: false,
    temperatureC: 17,
    humidityPercent: 58,
    windKph: 6,
  }),
  scenario({ phenomenon: 'mostly-clear', temperatureC: 29, humidityPercent: 45 }),
  scenario({ phenomenon: 'mostly-clear', isDay: false, temperatureC: 18, humidityPercent: 61 }),
  // Cloudy group, day and night.
  scenario({ phenomenon: 'partly-cloudy', temperatureC: 27, humidityPercent: 52, windKph: 12 }),
  scenario({
    phenomenon: 'partly-cloudy',
    isDay: false,
    temperatureC: 19,
    humidityPercent: 66,
    windKph: 8,
  }),
  scenario({ phenomenon: 'mostly-cloudy', temperatureC: 26, humidityPercent: 57, windKph: 12 }),
  scenario({ phenomenon: 'mostly-cloudy', isDay: false, temperatureC: 20, humidityPercent: 68 }),
  scenario({ phenomenon: 'cloudy', temperatureC: 24, humidityPercent: 63, windKph: 14 }),
  scenario({ phenomenon: 'cloudy', isDay: false, temperatureC: 18, humidityPercent: 70 }),
  scenario({ phenomenon: 'overcast', temperatureC: 21, humidityPercent: 74, windKph: 9 }),
  scenario({ phenomenon: 'overcast', isDay: false, temperatureC: 16, humidityPercent: 79 }),
  // Rain group.
  scenario({ phenomenon: 'drizzle', intensity: 0, temperatureC: 20, humidityPercent: 81 }),
  scenario({ phenomenon: 'freezing-drizzle', intensity: 1, temperatureC: 1, humidityPercent: 85 }),
  scenario({
    phenomenon: 'rain',
    intensity: 0,
    temperatureC: 23,
    humidityPercent: 76,
    windKph: 12,
  }),
  scenario({
    phenomenon: 'rain',
    intensity: 1,
    temperatureC: 22,
    humidityPercent: 84,
    windKph: 18,
  }),
  scenario({
    phenomenon: 'rain',
    intensity: 2,
    temperatureC: 21,
    humidityPercent: 92,
    windKph: 24,
  }),
  scenario({
    phenomenon: 'freezing-rain',
    intensity: 1,
    temperatureC: 0,
    humidityPercent: 88,
    windKph: 16,
  }),
  scenario({
    phenomenon: 'rain-showers',
    intensity: 1,
    temperatureC: 24,
    humidityPercent: 72,
    windKph: 15,
  }),
  scenario({
    phenomenon: 'rain-showers',
    intensity: 2,
    temperatureC: 22,
    humidityPercent: 85,
    windKph: 26,
  }),
  // Thunderstorm group.
  scenario({ phenomenon: 'thunderstorm', temperatureC: 26, humidityPercent: 88, windKph: 21 }),
  scenario({ phenomenon: 'thunderstorm-rain', temperatureC: 25, humidityPercent: 90, windKph: 24 }),
  scenario({
    phenomenon: 'heavy-thunderstorm',
    temperatureC: 27,
    humidityPercent: 93,
    windKph: 38,
  }),
  scenario({ phenomenon: 'thunderstorm-hail', temperatureC: 18, humidityPercent: 87, windKph: 29 }),
  scenario({ phenomenon: 'lightning', temperatureC: 24, humidityPercent: 79, windKph: 13 }),
  // Snow group (temperatures stay above the extreme-cold threshold on purpose).
  scenario({ phenomenon: 'snow', intensity: 0, temperatureC: 1, humidityPercent: 74, windKph: 11 }),
  scenario({
    phenomenon: 'snow',
    intensity: 1,
    temperatureC: -2,
    humidityPercent: 81,
    windKph: 15,
  }),
  scenario({
    phenomenon: 'snow',
    intensity: 2,
    temperatureC: -4,
    humidityPercent: 89,
    windKph: 19,
  }),
  scenario({
    phenomenon: 'snow-showers',
    intensity: 1,
    temperatureC: -1,
    humidityPercent: 83,
    windKph: 22,
  }),
  scenario({
    phenomenon: 'sleet',
    intensity: 1,
    temperatureC: 1,
    humidityPercent: 85,
    windKph: 17,
  }),
  scenario({
    phenomenon: 'ice-pellets',
    intensity: 2,
    temperatureC: -2,
    humidityPercent: 86,
    windKph: 20,
  }),
  scenario({
    phenomenon: 'blowing-snow',
    intensity: 2,
    temperatureC: -6,
    humidityPercent: 78,
    windKph: 42,
  }),
  scenario({
    phenomenon: 'hail',
    intensity: 2,
    temperatureC: 8,
    feelsLikeC: 6,
    humidityPercent: 77,
    windKph: 28,
  }),
  // Atmospheric group.
  scenario({ phenomenon: 'fog', temperatureC: 15, humidityPercent: 96, windKph: 4 }),
  scenario({ phenomenon: 'freezing-fog', temperatureC: -3, humidityPercent: 94, windKph: 5 }),
  scenario({ phenomenon: 'mist', temperatureC: 17, humidityPercent: 88, windKph: 6 }),
  scenario({ phenomenon: 'haze', temperatureC: 33, humidityPercent: 38, windKph: 8 }),
  scenario({
    phenomenon: 'cloudy',
    temperatureC: 26,
    feelsLikeC: 27,
    humidityPercent: 47,
    windKph: 42,
  }),
  scenario({ phenomenon: 'dust-storm', temperatureC: 36, humidityPercent: 18, windKph: 48 }),
  scenario({ phenomenon: 'sandstorm', temperatureC: 39, humidityPercent: 12, windKph: 55 }),
  scenario({ phenomenon: 'smoke', temperatureC: 29, humidityPercent: 44, windKph: 11 }),
  // Extreme group.
  scenario({ phenomenon: 'tornado', temperatureC: 24, humidityPercent: 91, windKph: 72 }),
  scenario({ phenomenon: 'tropical-storm', temperatureC: 28, humidityPercent: 94, windKph: 65 }),
  scenario({ phenomenon: 'cyclone', temperatureC: 29, humidityPercent: 96, windKph: 95 }),
  scenario({ phenomenon: 'hurricane', temperatureC: 30, humidityPercent: 97, windKph: 130 }),
  scenario({ phenomenon: 'flood', temperatureC: 23, humidityPercent: 95, windKph: 20 }),
  scenario({
    phenomenon: 'clear',
    temperatureC: 47,
    feelsLikeC: 51,
    humidityPercent: 15,
    windKph: 12,
  }),
  scenario({
    phenomenon: 'clear',
    temperatureC: -24,
    feelsLikeC: -31,
    humidityPercent: 58,
    windKph: 14,
  }),
  // Sun-path moments.
  scenario({
    phenomenon: 'mostly-clear',
    temperatureC: 24,
    sunriseOffsetMs: -18 * MINUTE_MS,
    sunsetOffsetMs: 11 * HOUR_MS,
  }),
  scenario({
    phenomenon: 'partly-cloudy',
    temperatureC: 28,
    sunriseOffsetMs: -11 * HOUR_MS,
    sunsetOffsetMs: 22 * MINUTE_MS,
  }),
];

export class DemoWeatherProvider implements WeatherProvider {
  async fetchCurrent(latitude: number, longitude: number, now: Date): Promise<WeatherReading> {
    const seed = Math.abs(Math.round(latitude * 10) * 31 + Math.round(longitude * 10));
    const found = SCENARIOS[seed % SCENARIOS.length];
    if (!found) {
      throw new Error('Demo weather scenario missing');
    }
    return {
      temperatureC: found.temperatureC,
      feelsLikeC: found.feelsLikeC,
      humidityPercent: found.humidityPercent,
      windKph: found.windKph,
      phenomenon: found.phenomenon,
      intensity: found.intensity,
      isDay: found.isDay,
      sunriseAt: new Date(now.getTime() + found.sunriseOffsetMs),
      sunsetAt: new Date(now.getTime() + found.sunsetOffsetMs),
      timezone: 'UTC',
    };
  }
}
