import { DomainException } from '@/shared/domain/domain-exception';
import type { PlaybackSession, VinylSide, VinylTrack } from '@/modules/vinyl/domain/types';

export type PlaybackAction = 'play' | 'pause' | 'resume' | 'seek' | 'track' | 'side' | 'stop';

export const PLAYBACK_ACTIONS: readonly PlaybackAction[] = [
  'play',
  'pause',
  'resume',
  'seek',
  'track',
  'side',
  'stop',
];

/**
 * What one partner did to the shared turntable.
 * play: needle placed on a track. seek: needle moved. track/side: record changed.
 * stop: needle lifted off.
 */
export type PlaybackCommand =
  | { type: 'play'; recordId: string; side: VinylSide; trackId: string; positionMs: number }
  | { type: 'pause'; recordId: string }
  | { type: 'resume'; recordId: string }
  | { type: 'seek'; recordId: string; positionMs: number }
  | { type: 'track'; recordId: string; trackId: string }
  | { type: 'side'; recordId: string; side: VinylSide }
  | { type: 'stop'; recordId: string };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function durationOf(tracks: readonly VinylTrack[], trackId: string | null): number {
  if (!trackId) {
    return 0;
  }
  return tracks.find((track) => track.id === trackId)?.durationMs ?? 0;
}

/** Where the needle is now. Playing sessions advance from startedAt and stop at the track end. */
export function livePosition(
  session: PlaybackSession,
  now: Date,
  tracks: readonly VinylTrack[],
): number {
  const duration = durationOf(tracks, session.trackId);
  if (session.status !== 'playing') {
    return clamp(session.positionMs, 0, duration);
  }
  const elapsed = Math.max(0, now.getTime() - session.startedAt.getTime());
  return clamp(session.positionMs + elapsed, 0, duration);
}

function requireTrack(tracks: readonly VinylTrack[], trackId: string): VinylTrack {
  const track = tracks.find((item) => item.id === trackId);
  if (!track) {
    throw new DomainException('TRACK_NOT_FOUND', 'That track is not on this record');
  }
  return track;
}

function requireSession(previous: PlaybackSession | null, recordId: string): PlaybackSession {
  if (!previous || previous.recordId !== recordId) {
    throw new DomainException(
      'PLAYBACK_NOT_STARTED',
      'Place the needle on this record before changing playback',
    );
  }
  return previous;
}

function firstTrackOn(tracks: readonly VinylTrack[], side: VinylSide): VinylTrack | null {
  return (
    tracks
      .filter((track) => track.side === side)
      .sort((left, right) => left.position - right.position)[0] ?? null
  );
}

/**
 * Applies one command and returns the next session. Pure: the caller loads the
 * previous session and the record's tracks, and persists the result.
 */
export function applyPlaybackCommand(input: {
  previous: PlaybackSession | null;
  command: PlaybackCommand;
  tracks: readonly VinylTrack[];
  homeId: string;
  userId: string;
  now: Date;
}): PlaybackSession {
  const { previous, command, tracks, now } = input;
  const base = {
    homeId: input.homeId,
    recordId: command.recordId,
    startedAt: now,
    revision: (previous?.revision ?? 0) + 1,
    updatedBy: input.userId,
    updatedAt: now,
  };

  if (command.type === 'play') {
    const track = requireTrack(tracks, command.trackId);
    if (track.side !== command.side) {
      throw new DomainException('TRACK_NOT_ON_SIDE', `That track is on side ${track.side}`);
    }
    return {
      ...base,
      side: track.side,
      trackId: track.id,
      status: 'playing',
      positionMs: clamp(command.positionMs, 0, track.durationMs),
    };
  }

  const current = requireSession(previous, command.recordId);
  const position = livePosition(current, now, tracks);

  switch (command.type) {
    case 'pause':
      return {
        ...base,
        side: current.side,
        trackId: current.trackId,
        status: current.status === 'stopped' ? 'stopped' : 'paused',
        positionMs: position,
      };
    case 'resume': {
      if (!current.trackId) {
        throw new DomainException('NO_TRACK_SELECTED', 'Choose a track first');
      }
      const duration = durationOf(tracks, current.trackId);
      return {
        ...base,
        side: current.side,
        trackId: current.trackId,
        status: 'playing',
        positionMs: position >= duration ? 0 : position,
      };
    }
    case 'seek': {
      if (!current.trackId) {
        throw new DomainException('NO_TRACK_SELECTED', 'Choose a track first');
      }
      return {
        ...base,
        side: current.side,
        trackId: current.trackId,
        status: current.status === 'stopped' ? 'paused' : current.status,
        positionMs: clamp(command.positionMs, 0, durationOf(tracks, current.trackId)),
      };
    }
    case 'track': {
      const track = requireTrack(tracks, command.trackId);
      return {
        ...base,
        side: track.side,
        trackId: track.id,
        status: current.status === 'playing' ? 'playing' : 'paused',
        positionMs: 0,
      };
    }
    case 'side':
      return {
        ...base,
        side: command.side,
        trackId: firstTrackOn(tracks, command.side)?.id ?? null,
        status: 'stopped',
        positionMs: 0,
      };
    case 'stop':
      return {
        ...base,
        side: current.side,
        trackId: current.trackId,
        status: 'stopped',
        positionMs: position,
      };
  }
}
