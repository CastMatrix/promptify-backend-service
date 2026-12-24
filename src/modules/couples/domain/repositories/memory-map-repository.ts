import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  MapJourneyRecord,
  MapJourneyStopRecord,
  MapMemoryMediaRecord,
  MapMemoryPrefsRecord,
  MapMemoryRecord,
} from '@/modules/couples/domain/memory-map';

export interface MemoryMapRepository {
  insertMemory(record: MapMemoryRecord, ctx?: PersistenceContext): Promise<void>;
  saveMemory(record: MapMemoryRecord, ctx?: PersistenceContext): Promise<void>;
  findMemory(id: string, ctx?: PersistenceContext): Promise<MapMemoryRecord | null>;
  listMemories(homeId: string, ctx?: PersistenceContext): Promise<MapMemoryRecord[]>;
  insertMedia(record: MapMemoryMediaRecord, ctx?: PersistenceContext): Promise<void>;
  listMedia(memoryIds: string[], ctx?: PersistenceContext): Promise<MapMemoryMediaRecord[]>;
  deleteMedia(memoryId: string, ctx?: PersistenceContext): Promise<void>;
  insertJourney(record: MapJourneyRecord, ctx?: PersistenceContext): Promise<void>;
  saveJourney(record: MapJourneyRecord, ctx?: PersistenceContext): Promise<void>;
  findJourney(id: string, ctx?: PersistenceContext): Promise<MapJourneyRecord | null>;
  listJourneys(homeId: string, ctx?: PersistenceContext): Promise<MapJourneyRecord[]>;
  deleteJourney(id: string, ctx?: PersistenceContext): Promise<void>;
  replaceStops(
    journeyId: string,
    stops: MapJourneyStopRecord[],
    ctx?: PersistenceContext,
  ): Promise<void>;
  listStops(journeyIds: string[], ctx?: PersistenceContext): Promise<MapJourneyStopRecord[]>;
  findPrefs(userId: string, ctx?: PersistenceContext): Promise<MapMemoryPrefsRecord | null>;
  savePrefs(record: MapMemoryPrefsRecord, ctx?: PersistenceContext): Promise<void>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
