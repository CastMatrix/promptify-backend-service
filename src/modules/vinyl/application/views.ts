import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import {
  directionFor,
  hasReveal,
  revealUnlocked,
  type RecordDirection,
} from '@/modules/vinyl/domain/policy';
import { livePosition } from '@/modules/vinyl/domain/playback';
import type {
  PlaybackSession,
  PlaybackStatus,
  RecordStatus,
  RecordSummary,
  VinylRecord,
  VinylSide,
  VinylTrack,
} from '@/modules/vinyl/domain/types';
import type { HomeDirectory } from '@/modules/vinyl/application/ports';

export interface PersonView {
  id: string;
  name: string;
}

export interface RecordSummaryView {
  id: string;
  title: string;
  labelText: string | null;
  labelColor: string;
  coverPhotoUrl: string | null;
  status: RecordStatus;
  direction: RecordDirection;
  from: PersonView;
  trackCount: number;
  totalDurationMs: number;
  hasReveal: boolean;
  sentAt: string | null;
  firstPlayedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrackView {
  id: string;
  side: VinylSide;
  position: number;
  title: string;
  durationMs: number;
  contentType: string;
  audioUrl: string;
}

export interface RevealView {
  locked: boolean;
  message: string | null;
  photoUrl: string | null;
}

export interface RecordView extends RecordSummaryView {
  sides: Record<VinylSide, TrackView[]>;
  reveal: RevealView | null;
}

export interface PlaybackStateView {
  recordId: string;
  side: VinylSide;
  trackId: string | null;
  status: PlaybackStatus;
  positionMs: number;
  startedAt: number;
  revision: number;
  updatedBy: string;
  serverTime: number;
}

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

/** Builds client views. Media keys never leave the server; clients get short-lived signed URLs. */
export class RecordPresenter {
  constructor(
    private readonly dependencies: {
      storage: ObjectStorage;
      directory: HomeDirectory;
      urlTtlSeconds: number;
    },
  ) {}

  async summary(input: RecordSummary, userId: string): Promise<RecordSummaryView> {
    const { record } = input;
    const name =
      (await this.dependencies.directory.displayName(record.creatorId)) ?? 'Your partner';
    return {
      id: record.id,
      title: record.title,
      labelText: record.labelText,
      labelColor: record.labelColor,
      coverPhotoUrl: await this.url(record.coverPhotoKey),
      status: record.status,
      direction: directionFor(record, userId),
      from: { id: record.creatorId, name },
      trackCount: input.trackCount,
      totalDurationMs: input.totalDurationMs,
      hasReveal: hasReveal(record),
      sentAt: iso(record.sentAt),
      firstPlayedAt: iso(record.firstPlayedAt),
      completedAt: iso(record.completedAt),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  async detail(record: VinylRecord, tracks: VinylTrack[], userId: string): Promise<RecordView> {
    const summary = await this.summary(
      {
        record,
        trackCount: tracks.length,
        totalDurationMs: tracks.reduce((sum, track) => sum + track.durationMs, 0),
      },
      userId,
    );
    const ordered = [...tracks].sort((left, right) => left.position - right.position);
    const views = await Promise.all(ordered.map((track) => this.track(track)));
    return {
      ...summary,
      sides: {
        A: views.filter((track) => track.side === 'A'),
        B: views.filter((track) => track.side === 'B'),
      },
      reveal: await this.reveal(record, userId),
    };
  }

  private async reveal(record: VinylRecord, userId: string): Promise<RevealView | null> {
    if (!hasReveal(record)) {
      return null;
    }
    if (!revealUnlocked(record, userId)) {
      return { locked: true, message: null, photoUrl: null };
    }
    return {
      locked: false,
      message: record.revealMessage,
      photoUrl: await this.url(record.revealPhotoKey),
    };
  }

  private async track(track: VinylTrack): Promise<TrackView> {
    return {
      id: track.id,
      side: track.side,
      position: track.position,
      title: track.title,
      durationMs: track.durationMs,
      contentType: track.contentType,
      audioUrl: await this.dependencies.storage.createDownloadUrl(
        track.audioKey,
        this.dependencies.urlTtlSeconds,
      ),
    };
  }

  private async url(key: string | null): Promise<string | null> {
    if (!key) {
      return null;
    }
    return this.dependencies.storage.createDownloadUrl(key, this.dependencies.urlTtlSeconds);
  }
}

export function presentPlayback(
  session: PlaybackSession,
  tracks: readonly VinylTrack[],
  now: Date,
): PlaybackStateView {
  return {
    recordId: session.recordId,
    side: session.side,
    trackId: session.trackId,
    status: session.status,
    positionMs: livePosition(session, now, tracks),
    startedAt: now.getTime(),
    revision: session.revision,
    updatedBy: session.updatedBy,
    serverTime: now.getTime(),
  };
}
