import {
  CreateMapJourney,
  CreateMapMemory,
  DeleteMapMemory,
  GetMapMemory,
  GetMemoryMap,
  MemoryMapViews,
  ReliveMemoryDay,
  UpdateMapMemory,
  MEMORY_MAP_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/memory-map';
import type { MemoryMapRepository } from '@/modules/couples/domain/repositories/memory-map-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type {
  MapJourneyRecord,
  MapJourneyStopRecord,
  MapMemoryMediaRecord,
  MapMemoryPrefsRecord,
  MapMemoryRecord,
} from '@/modules/couples/domain/memory-map';
import { inBounds, normalizeBounds } from '@/modules/couples/domain/memory-map';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';
import { NotFoundError, ValidationError } from '@/shared/errors/app-error';

const NOW = new Date('2026-12-24T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const PHOTO = `vinyl/${HOME_ID}/snap-photo/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`;

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeMaps(): MemoryMapRepository {
  const memories = new Map<string, MapMemoryRecord>();
  const media: MapMemoryMediaRecord[] = [];
  const journeys = new Map<string, MapJourneyRecord>();
  const stops: MapJourneyStopRecord[] = [];
  const prefs = new Map<string, MapMemoryPrefsRecord>();
  return {
    insertMemory: async (record) => {
      memories.set(record.id, record);
    },
    saveMemory: async (record) => {
      memories.set(record.id, record);
    },
    findMemory: async (id) => memories.get(id) ?? null,
    listMemories: async (homeId) =>
      [...memories.values()].filter((memory) => memory.homeId === homeId && !memory.deletedAt),
    insertMedia: async (record) => {
      media.push(record);
    },
    listMedia: async (ids) => media.filter((item) => ids.includes(item.memoryId)),
    deleteMedia: async (memoryId) => {
      for (let index = media.length - 1; index >= 0; index -= 1) {
        if (media[index]?.memoryId === memoryId) {
          media.splice(index, 1);
        }
      }
    },
    insertJourney: async (record) => {
      journeys.set(record.id, record);
    },
    saveJourney: async (record) => {
      journeys.set(record.id, record);
    },
    findJourney: async (id) => journeys.get(id) ?? null,
    listJourneys: async (homeId) => [...journeys.values()].filter((journey) => journey.homeId === homeId),
    deleteJourney: async (id) => {
      journeys.delete(id);
    },
    replaceStops: async (journeyId, next) => {
      for (let index = stops.length - 1; index >= 0; index -= 1) {
        if (stops[index]?.journeyId === journeyId) {
          stops.splice(index, 1);
        }
      }
      stops.push(...next);
    },
    listStops: async (ids) => stops.filter((stop) => ids.includes(stop.journeyId)),
    findPrefs: async (userId) => prefs.get(userId) ?? null,
    savePrefs: async (record) => {
      prefs.set(record.userId, record);
    },
    deleteByHomeId: async (homeId) => {
      for (const [id, memory] of memories) {
        if (memory.homeId === homeId) {
          memories.delete(id);
        }
      }
    },
  };
}

function couplesFor(userHome: HomeRecord | null): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) => {
      if (!userHome) {
        return null;
      }
      if (userId === userHome.creatorId || userId === userHome.invitedId) {
        return userHome;
      }
      return null;
    },
  } as unknown as CoupleRepository;
}

describe('memory map', () => {
  const maps = fakeMaps();
  const couples = couplesFor(home);
  const views = new MemoryMapViews({ maps, couples });
  const published: string[] = [];
  const publisher = {
    toUser: (_userId: string, event: string) => {
      published.push(event);
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
  const deps = { maps, views, publisher };
  const create = new CreateMapMemory(deps);
  const update = new UpdateMapMemory(deps);
  const remove = new DeleteMapMemory(deps);
  const board = new GetMemoryMap({ views });
  const detail = new GetMapMemory({ views });
  const relive = new ReliveMemoryDay({ views });
  const journey = new CreateMapJourney(deps);

  it('creates a private memory the partner cannot see', async () => {
    const created = await create.execute({
      userId: USER_A,
      now: NOW,
      title: 'Quiet morning',
      visibility: 'private',
      memoryDate: '2025-12-24',
      latitude: 12.9716,
      longitude: 77.5946,
      locationSource: 'photo_exif',
      media: [{ mediaKey: PHOTO, metadataAvailable: true }],
    });
    expect(created.memories).toHaveLength(1);
    expect(created.counts.mine).toBe(1);
    const partner = await board.execute({ userId: USER_B });
    expect(partner.memories).toHaveLength(0);
    expect(published).toContain(MEMORY_MAP_UPDATE_EVENT);
  });

  it('lets the partner see a memory shared with them', async () => {
    await create.execute({
      userId: USER_A,
      now: NOW,
      title: 'Shared with you',
      visibility: 'partner',
      memoryDate: '2026-12-20',
      latitude: 12.97,
      longitude: 77.59,
    });
    const partner = await board.execute({ userId: USER_B, filter: 'partner' });
    expect(partner.memories.some((memory) => memory.title === 'Shared with you')).toBe(true);
    expect(partner.memories[0]?.ownership).toBe('partner');
  });

  it('marks shared memories as ours for both partners', async () => {
    await create.execute({
      userId: USER_A,
      now: NOW,
      title: 'Our evening',
      visibility: 'shared',
      memoryDate: '2026-12-24',
      latitude: 13.08,
      longitude: 80.27,
    });
    const mine = await board.execute({ userId: USER_A, filter: 'ours' });
    const theirs = await board.execute({ userId: USER_B, filter: 'ours' });
    expect(mine.memories.some((memory) => memory.title === 'Our evening')).toBe(true);
    expect(theirs.memories.some((memory) => memory.title === 'Our evening')).toBe(true);
  });

  it('hides memories outside the requested bounds', async () => {
    const view = await board.execute({
      userId: USER_A,
      north: 13,
      south: 12.9,
      east: 77.7,
      west: 77.5,
    });
    expect(view.memories.every((memory) => (memory.latitude ?? 0) < 13)).toBe(true);
    expect(view.memories.some((memory) => memory.title === 'Our evening')).toBe(false);
  });

  it('blocks a stranger and invalid coordinates', async () => {
    await expect(board.execute({ userId: USER_C })).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      create.execute({
        userId: USER_A,
        title: 'Bad pin',
        latitude: 120,
        longitude: 77,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('lets only the creator edit or delete', async () => {
    const created = await create.execute({
      userId: USER_A,
      now: NOW,
      title: 'Editable',
      visibility: 'shared',
      memoryDate: '2026-11-01',
    });
    const id = created.memories.find((memory) => memory.title === 'Editable')!.id;
    await expect(
      update.execute({ userId: USER_B, memoryId: id, title: 'Nope' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await update.execute({ userId: USER_A, memoryId: id, visibility: 'partner' });
    const after = await detail.execute({ userId: USER_A, memoryId: id });
    expect(after.visibility).toBe('partner');
    await remove.execute({ userId: USER_A, memoryId: id, now: NOW });
    await expect(detail.execute({ userId: USER_A, memoryId: id })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('relives memories by original date, not upload date', async () => {
    const view = await relive.execute({ userId: USER_A, date: '2026-12-24', now: NOW });
    expect(view.memories.some((memory) => memory.memoryDate === '2025-12-24')).toBe(true);
    expect(view.yearsAgo).toBe(1);
  });

  it('creates a journey from visible memories in order', async () => {
    const current = await board.execute({ userId: USER_A });
    const ids = current.memories.slice(0, 2).map((memory) => memory.id);
    const view = await journey.execute({
      userId: USER_A,
      now: NOW,
      title: 'First weekend',
      memoryIds: ids,
    });
    expect(view.journeys[0]?.title).toBe('First weekend');
    expect(view.journeys[0]?.stops.map((stop) => stop.id)).toEqual(ids);
  });

  it('accepts a bounding box and rejects inverted latitudes', () => {
    const bounds = normalizeBounds({ north: 13, south: 12, east: 78, west: 77 });
    expect(bounds && inBounds(12.97, 77.59, bounds)).toBe(true);
    expect(() => normalizeBounds({ north: 12, south: 13, east: 78, west: 77 })).toThrow();
  });
});
