export type VinylSide = 'A' | 'B';
export type RecordStatus = 'draft' | 'sent';
export type PlaybackStatus = 'playing' | 'paused' | 'stopped';
export type MediaPurpose =
  | 'track-audio'
  | 'cover-photo'
  | 'reveal-photo'
  | 'avatar-photo'
  | 'snap-photo'
  | 'chat-photo'
  | 'voice-note'
  | 'capsule-video';

export const VINYL_SIDES: readonly VinylSide[] = ['A', 'B'];

/**
 * A personal record one partner makes for the other.
 * The reveal (message and/or photo) stays hidden from the recipient until they finish listening.
 */
export interface VinylRecord {
  id: string;
  homeId: string;
  creatorId: string;
  recipientId: string | null;
  title: string;
  labelText: string | null;
  labelColor: string;
  coverPhotoKey: string | null;
  revealMessage: string | null;
  revealPhotoKey: string | null;
  status: RecordStatus;
  sentAt: Date | null;
  firstPlayedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VinylTrack {
  id: string;
  recordId: string;
  side: VinylSide;
  position: number;
  title: string;
  audioKey: string;
  durationMs: number;
  contentType: string;
  sizeBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * The latest shared turntable state for a home. One row per home.
 * positionMs was true at startedAt (server clock). While playing, the live position is
 * positionMs + (now - startedAt).
 */
export interface PlaybackSession {
  homeId: string;
  recordId: string;
  side: VinylSide;
  trackId: string | null;
  status: PlaybackStatus;
  positionMs: number;
  startedAt: Date;
  revision: number;
  updatedBy: string;
  updatedAt: Date;
}

export interface RecordSummary {
  record: VinylRecord;
  trackCount: number;
  totalDurationMs: number;
}
