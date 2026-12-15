import {
  moonPhaseAt,
  resolveCondition,
  sunProgressAt,
  type WeatherReading,
} from '@/modules/couples/domain/weather';
import { DemoWeatherProvider } from '@/modules/couples/infrastructure/adapters/demo-weather-provider';
import { phenomenonForWmo } from '@/modules/couples/infrastructure/adapters/open-meteo-provider';
import { GetPartnerWeather } from '@/modules/couples/application/use-cases/weather';
import { LocationViews } from '@/modules/couples/application/use-cases/location';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { UserLocationRecord } from '@/modules/couples/domain/location';
import type { HomeRecord } from '@/modules/couples/domain/types';

const NOW = new Date('2026-12-10T10:30:00Z');
const HOUR = 3_600_000;

function reading(overrides: Partial<WeatherReading>): WeatherReading {
  return {
    temperatureC: 24,
    feelsLikeC: 25,
    humidityPercent: 60,
    windKph: 10,
    phenomenon: 'clear',
    intensity: 1,
    isDay: true,
    sunriseAt: new Date(NOW.getTime() - 4 * HOUR),
    sunsetAt: new Date(NOW.getTime() + 4 * HOUR),
    timezone: 'UTC',
    ...overrides,
  };
}

describe('sunProgressAt', () => {
  it('is 0.5 midday and null outside daylight', () => {
    const sunrise = new Date(NOW.getTime() - 2 * HOUR);
    const sunset = new Date(NOW.getTime() + 2 * HOUR);
    expect(sunProgressAt(sunrise, sunset, NOW)).toBeCloseTo(0.5);
    expect(sunProgressAt(sunrise, sunset, new Date(NOW.getTime() - 3 * HOUR))).toBeNull();
    expect(sunProgressAt(null, sunset, NOW)).toBeNull();
  });
});

describe('resolveCondition', () => {
  it('splits the clear family by day and night', () => {
    expect(resolveCondition(reading({ phenomenon: 'clear' }), NOW)).toBe('clear-day');
    expect(resolveCondition(reading({ phenomenon: 'clear', isDay: false }), NOW)).toBe(
      'clear-night',
    );
    expect(resolveCondition(reading({ phenomenon: 'mostly-clear' }), NOW)).toBe('mostly-clear-day');
    expect(resolveCondition(reading({ phenomenon: 'partly-cloudy' }), NOW)).toBe(
      'partly-cloudy-day',
    );
    expect(resolveCondition(reading({ phenomenon: 'cloudy', isDay: false }), NOW)).toBe(
      'cloudy-night',
    );
    expect(resolveCondition(reading({ phenomenon: 'overcast', isDay: false }), NOW)).toBe(
      'overcast-night',
    );
    expect(resolveCondition(reading({ phenomenon: 'mostly-cloudy' }), NOW)).toBe(
      'mostly-cloudy-day',
    );
  });

  it('splits rain and snow by intensity', () => {
    expect(resolveCondition(reading({ phenomenon: 'rain', intensity: 0 }), NOW)).toBe('light-rain');
    expect(resolveCondition(reading({ phenomenon: 'rain', intensity: 1 }), NOW)).toBe('rain');
    expect(resolveCondition(reading({ phenomenon: 'rain', intensity: 2 }), NOW)).toBe('heavy-rain');
    expect(resolveCondition(reading({ phenomenon: 'snow', intensity: 0 }), NOW)).toBe('light-snow');
    expect(resolveCondition(reading({ phenomenon: 'snow', intensity: 2 }), NOW)).toBe('heavy-snow');
    expect(resolveCondition(reading({ phenomenon: 'rain-showers', intensity: 1 }), NOW)).toBe(
      'rain-showers',
    );
    expect(resolveCondition(reading({ phenomenon: 'rain-showers', intensity: 2 }), NOW)).toBe(
      'heavy-rain-showers',
    );
  });

  it('applies universal overrides: flood alert, extremes, strong wind', () => {
    expect(
      resolveCondition(reading({ phenomenon: 'rain', intensity: 2, alerts: ['flood'] }), NOW),
    ).toBe('flood');
    expect(resolveCondition(reading({ phenomenon: 'flood' }), NOW)).toBe('flood');
    expect(resolveCondition(reading({ temperatureC: 47 }), NOW)).toBe('extreme-heat');
    expect(resolveCondition(reading({ temperatureC: -24 }), NOW)).toBe('extreme-cold');
    // Severe phenomena keep their own scene even at extreme temperatures.
    expect(resolveCondition(reading({ phenomenon: 'thunderstorm', temperatureC: 47 }), NOW)).toBe(
      'thunderstorm',
    );
    expect(resolveCondition(reading({ phenomenon: 'cloudy', windKph: 42 }), NOW)).toBe('windy');
    // Strong wind does not replace blowing snow.
    expect(
      resolveCondition(reading({ phenomenon: 'blowing-snow', windKph: 42, temperatureC: -6 }), NOW),
    ).toBe('blowing-snow');
  });

  it('uses sunrise and sunset scenes near the horizon', () => {
    const dawn = reading({
      phenomenon: 'mostly-clear',
      sunriseAt: new Date(NOW.getTime() - 10 * 60_000),
      sunsetAt: new Date(NOW.getTime() + 11 * HOUR),
    });
    expect(resolveCondition(dawn, NOW)).toBe('sunrise');
    const dusk = reading({
      phenomenon: 'partly-cloudy',
      sunriseAt: new Date(NOW.getTime() - 11 * HOUR),
      sunsetAt: new Date(NOW.getTime() + 10 * 60_000),
    });
    expect(resolveCondition(dusk, NOW)).toBe('sunset');
  });

  it('maps the precipitation and storm phenomena one to one', () => {
    expect(resolveCondition(reading({ phenomenon: 'fog' }), NOW)).toBe('fog');
    expect(resolveCondition(reading({ phenomenon: 'freezing-fog' }), NOW)).toBe('freezing-fog');
    expect(resolveCondition(reading({ phenomenon: 'drizzle' }), NOW)).toBe('drizzle');
    expect(resolveCondition(reading({ phenomenon: 'thunderstorm' }), NOW)).toBe('thunderstorm');
    expect(resolveCondition(reading({ phenomenon: 'thunderstorm-hail' }), NOW)).toBe(
      'thunderstorm-hail',
    );
    expect(resolveCondition(reading({ phenomenon: 'lightning' }), NOW)).toBe('lightning');
    expect(resolveCondition(reading({ phenomenon: 'hail' }), NOW)).toBe('hail');
    expect(resolveCondition(reading({ phenomenon: 'tornado' }), NOW)).toBe('tornado');
    expect(resolveCondition(reading({ phenomenon: 'hurricane' }), NOW)).toBe('hurricane');
  });
});

describe('Open-Meteo WMO table (adapter-private vocabulary)', () => {
  it('maps every standard WMO code onto a canonical phenomenon', () => {
    const expected: Record<number, [string, number]> = {
      0: ['clear', 1],
      1: ['mostly-clear', 1],
      2: ['partly-cloudy', 1],
      3: ['cloudy', 1],
      45: ['fog', 1],
      48: ['freezing-fog', 1],
      51: ['drizzle', 0],
      53: ['drizzle', 1],
      55: ['drizzle', 2],
      56: ['freezing-drizzle', 0],
      57: ['freezing-drizzle', 1],
      61: ['rain', 0],
      63: ['rain', 1],
      65: ['rain', 2],
      66: ['freezing-rain', 1],
      67: ['freezing-rain', 2],
      71: ['snow', 0],
      73: ['snow', 1],
      75: ['snow', 2],
      77: ['snow', 0],
      80: ['rain-showers', 0],
      81: ['rain-showers', 1],
      82: ['rain-showers', 2],
      85: ['snow-showers', 0],
      86: ['snow-showers', 2],
      95: ['thunderstorm', 1],
      96: ['thunderstorm-hail', 1],
      99: ['thunderstorm-hail', 2],
    };
    for (const [code, [phenomenon, intensity]] of Object.entries(expected)) {
      expect(phenomenonForWmo(Number(code))).toEqual({ phenomenon, intensity });
    }
    expect(phenomenonForWmo(12345).phenomenon).toBe('clear');
  });

  it('round-trips WMO codes through the resolver to drawable conditions', () => {
    const viaCode = (code: number, isDay = true): string => {
      const mapped = phenomenonForWmo(code);
      return resolveCondition(
        reading({ phenomenon: mapped.phenomenon, intensity: mapped.intensity, isDay }),
        NOW,
      );
    };
    expect(viaCode(0)).toBe('clear-day');
    expect(viaCode(1)).toBe('mostly-clear-day');
    expect(viaCode(3, false)).toBe('cloudy-night');
    expect(viaCode(48)).toBe('freezing-fog');
    expect(viaCode(61)).toBe('light-rain');
    expect(viaCode(65)).toBe('heavy-rain');
    expect(viaCode(82)).toBe('heavy-rain-showers');
    expect(viaCode(99)).toBe('thunderstorm-hail');
  });
});

describe('moonPhaseAt', () => {
  it('knows the reference new moon and the full moon half a cycle later', () => {
    const newMoon = moonPhaseAt(new Date(Date.UTC(2000, 0, 6, 18, 14)));
    expect(newMoon.phase).toBeCloseTo(0, 1);
    expect(newMoon.illumination).toBeLessThan(0.01);
    expect(newMoon.label).toBe('New Moon');

    const fullMoon = moonPhaseAt(new Date(Date.UTC(2000, 0, 21, 12, 30)));
    expect(fullMoon.phase).toBeCloseTo(0.5, 1);
    expect(fullMoon.illumination).toBeGreaterThan(0.99);
    expect(fullMoon.label).toBe('Full Moon');
  });
});

describe('DemoWeatherProvider', () => {
  it('is deterministic per coordinate pair', async () => {
    const provider = new DemoWeatherProvider();
    const first = await provider.fetchCurrent(13.0827, 80.2707, NOW);
    const second = await provider.fetchCurrent(13.0827, 80.2707, NOW);
    expect(second).toEqual(first);
  });

  it('produces daytime and night-time scenes across places', async () => {
    const provider = new DemoWeatherProvider();
    const readings = await Promise.all(
      [
        [12.9716, 77.5946],
        [13.0827, 80.2707],
        [28.6139, 77.209],
        [19.076, 72.8777],
        [51.5074, -0.1278],
      ].map(([lat, lng]) => provider.fetchCurrent(lat as number, lng as number, NOW)),
    );
    const conditions = new Set(readings.map((item) => resolveCondition(item, NOW)));
    expect(conditions.size).toBeGreaterThan(1);
  });

  it('covers every drawable condition across its scenario table', async () => {
    const provider = new DemoWeatherProvider();
    const conditions = new Set<string>();
    for (let step = 0; step < 50; step += 1) {
      const readingAtPlace = await provider.fetchCurrent(0, step / 10, NOW);
      conditions.add(resolveCondition(readingAtPlace, NOW));
    }
    expect([...conditions].sort()).toEqual(
      [
        'blowing-snow',
        'clear-day',
        'clear-night',
        'cloudy-day',
        'cloudy-night',
        'cyclone',
        'drizzle',
        'dust-storm',
        'extreme-cold',
        'extreme-heat',
        'flood',
        'fog',
        'freezing-drizzle',
        'freezing-fog',
        'freezing-rain',
        'hail',
        'haze',
        'heavy-rain',
        'heavy-rain-showers',
        'heavy-snow',
        'heavy-thunderstorm',
        'hurricane',
        'ice-pellets',
        'light-rain',
        'light-snow',
        'lightning',
        'mist',
        'mostly-clear-day',
        'mostly-clear-night',
        'mostly-cloudy-day',
        'mostly-cloudy-night',
        'overcast-day',
        'overcast-night',
        'partly-cloudy-day',
        'partly-cloudy-night',
        'rain',
        'rain-showers',
        'sandstorm',
        'sleet',
        'smoke',
        'snow',
        'snow-showers',
        'sunrise',
        'sunset',
        'thunderstorm',
        'thunderstorm-hail',
        'thunderstorm-rain',
        'tornado',
        'tropical-storm',
        'windy',
      ].sort(),
    );
  });
});

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeLocations(rows: UserLocationRecord[]): LocationRepository {
  return {
    findByUserId: async (userId: string) => rows.find((row) => row.userId === userId) ?? null,
    findByHomeId: async (homeId: string) => rows.filter((row) => row.homeId === homeId),
    upsert: async () => undefined,
    deleteByUserId: async () => undefined,
    deleteByHomeId: async () => undefined,
  };
}

function fakeCouples(): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      userId === USER_A || userId === USER_B ? home : null,
  } as unknown as CoupleRepository;
}

describe('GetPartnerWeather', () => {
  const partnerFix: UserLocationRecord = {
    userId: USER_B,
    homeId: HOME_ID,
    latitude: 13.0827,
    longitude: 80.2707,
    accuracyMeters: 20,
    cityName: 'Chennai',
    geocodeLatitude: 13.0827,
    geocodeLongitude: 80.2707,
    updatedAt: NOW,
  };

  it('is unavailable when the partner has no shared fix', async () => {
    const locations = fakeLocations([]);
    const views = new LocationViews({
      locations,
      couples: fakeCouples(),
      presence: { isOnline: async () => true },
    });
    let calls = 0;
    const useCase = new GetPartnerWeather({
      locations,
      views,
      provider: {
        fetchCurrent: async () => {
          calls += 1;
          return reading({});
        },
      },
      source: 'demo',
    });
    const view = await useCase.execute({ userId: USER_A, now: NOW });
    expect(view.available).toBe(false);
    expect(view.condition).toBeNull();
    expect(calls).toBe(0);
  });

  it('resolves the partner sky and caches per grid cell', async () => {
    const locations = fakeLocations([partnerFix]);
    const views = new LocationViews({
      locations,
      couples: fakeCouples(),
      presence: { isOnline: async () => true },
    });
    let calls = 0;
    const useCase = new GetPartnerWeather({
      locations,
      views,
      provider: {
        fetchCurrent: async () => {
          calls += 1;
          return reading({ phenomenon: 'rain', intensity: 1, temperatureC: 22 });
        },
      },
      source: 'demo',
    });

    const first = await useCase.execute({ userId: USER_A, now: NOW });
    expect(first.available).toBe(true);
    expect(first.condition).toBe('rain');
    expect(first.temperatureC).toBe(22);
    expect(first.moonPhase).not.toBeNull();
    expect(first.source).toBe('demo');

    const second = await useCase.execute({
      userId: USER_A,
      now: new Date(NOW.getTime() + 5 * 60_000),
    });
    expect(second).toEqual(first);
    expect(calls).toBe(1);
  });

  it("resolves the caller's own sky with subject 'mine'", async () => {
    const ownFix: UserLocationRecord = {
      ...partnerFix,
      userId: USER_A,
      latitude: 12.9716,
      longitude: 77.5946,
      cityName: 'Bengaluru',
    };
    const locations = fakeLocations([ownFix]);
    const views = new LocationViews({
      locations,
      couples: fakeCouples(),
      presence: { isOnline: async () => true },
    });
    const useCase = new GetPartnerWeather({
      locations,
      views,
      provider: {
        fetchCurrent: async () => reading({ phenomenon: 'clear', temperatureC: 30 }),
      },
      source: 'demo',
    });

    // Partner subject sees no fix (only mine is stored)...
    const partnerView = await useCase.execute({ userId: USER_A, now: NOW });
    expect(partnerView.available).toBe(false);
    // ...while my own subject resolves my sky.
    const ownView = await useCase.execute({ userId: USER_A, now: NOW, subject: 'mine' });
    expect(ownView.available).toBe(true);
    expect(ownView.condition).toBe('clear-day');
    expect(ownView.temperatureC).toBe(30);
  });

  it("is unavailable for subject 'mine' when the caller has no shared fix", async () => {
    const locations = fakeLocations([partnerFix]);
    const views = new LocationViews({
      locations,
      couples: fakeCouples(),
      presence: { isOnline: async () => true },
    });
    const useCase = new GetPartnerWeather({
      locations,
      views,
      provider: { fetchCurrent: async () => reading({}) },
      source: 'demo',
    });

    const ownView = await useCase.execute({ userId: USER_A, now: NOW, subject: 'mine' });
    expect(ownView.available).toBe(false);
    expect(ownView.condition).toBeNull();
  });
});
