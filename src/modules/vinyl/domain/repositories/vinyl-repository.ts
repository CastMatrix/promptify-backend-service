import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  PlaybackSession,
  RecordSummary,
  VinylRecord,
  VinylSide,
  VinylTrack,
} from '@/modules/vinyl/domain/types';

export type RecordBox = 'received' | 'sent' | 'all';

export interface RecordListQuery {
  homeId: string;
  userId: string;
  box: RecordBox;
  page: number;
  limit: number;
}

export interface VinylRepository {
  insertRecord(record: VinylRecord, ctx?: PersistenceContext): Promise<void>;
  saveRecord(record: VinylRecord, ctx?: PersistenceContext): Promise<void>;
  findRecord(
    homeId: string,
    recordId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<VinylRecord | null>;
  deleteRecord(recordId: string, ctx?: PersistenceContext): Promise<void>;
  listRecords(
    query: RecordListQuery,
    ctx?: PersistenceContext,
  ): Promise<{ items: RecordSummary[]; total: number }>;
  listTracks(recordId: string, ctx?: PersistenceContext): Promise<VinylTrack[]>;
  insertTrack(track: VinylTrack, ctx?: PersistenceContext): Promise<void>;
  saveTracks(tracks: VinylTrack[], ctx?: PersistenceContext): Promise<void>;
  deleteTrack(recordId: string, trackId: string, ctx?: PersistenceContext): Promise<void>;
  countTracks(recordId: string, side: VinylSide, ctx?: PersistenceContext): Promise<number>;
  findSession(
    homeId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<PlaybackSession | null>;
  saveSession(session: PlaybackSession, ctx?: PersistenceContext): Promise<void>;
  listRecordsByHomeId(homeId: string, ctx?: PersistenceContext): Promise<VinylRecord[]>;
  countRecords(homeId: string, ctx?: PersistenceContext): Promise<number>;
  /**
   * Takes a transaction-scoped advisory lock for the home so concurrent
   * writers (for example two partners creating records at the same time)
   * serialize. Must be called inside a unit of work.
   */
  lockHomeForWrite(homeId: string, ctx?: PersistenceContext): Promise<void>;
  deleteSessionByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
