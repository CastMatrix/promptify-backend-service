import type { DomainException } from '@/shared/domain/domain-exception';
import { applyPlaybackCommand, livePosition } from '@/modules/vinyl/domain/playback';
import type { PlaybackSession, VinylTrack } from '@/modules/vinyl/domain/types';

const HOME = '11111111-1111-4111-8111-111111111111';
const RECORD = '22222222-2222-4222-8222-222222222222';
const A1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const A2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const B1 = 'bbbbbbbb-0000-4000-8000-000000000001';
const ME = '33333333-3333-4333-8333-333333333333';
const PARTNER = '44444444-4444-4444-8444-444444444444';

function track(id: string, side: 'A' | 'B', position: number, durationMs: number): VinylTrack {
  const now = new Date('2026-12-10T10:00:00Z');
  return {
    id,
    recordId: RECORD,
    side,
    position,
    title: `Track ${id.slice(-1)}`,
    audioKey: `vinyl/${HOME}/track-audio/${id}.m4a`,
    durationMs,
    contentType: 'audio/mp4',
    sizeBytes: 1000,
    createdAt: now,
    updatedAt: now,
  };
}

const tracks = [track(A1, 'A', 1, 60_000), track(A2, 'A', 2, 30_000), track(B1, 'B', 1, 45_000)];
const t0 = new Date('2026-12-10T10:00:00.000Z');
const at = (ms: number) => new Date(t0.getTime() + ms);

function play(positionMs = 0, now = t0, previous: PlaybackSession | null = null): PlaybackSession {
  return applyPlaybackCommand({
    previous,
    command: { type: 'play', recordId: RECORD, side: 'A', trackId: A1, positionMs },
    tracks,
    homeId: HOME,
    userId: ME,
    now,
  });
}

describe('vinyl playback', () => {
  it('starts playing from the needle position with a server timestamp', () => {
    const session = play(5_000);
    expect(session).toMatchObject({
      homeId: HOME,
      recordId: RECORD,
      side: 'A',
      trackId: A1,
      status: 'playing',
      positionMs: 5_000,
      revision: 1,
      updatedBy: ME,
    });
    expect(session.startedAt).toEqual(t0);
  });

  it('advances the live position while playing and stops at the end of the track', () => {
    const session = play(5_000);
    expect(livePosition(session, at(2_500), tracks)).toBe(7_500);
    expect(livePosition(session, at(120_000), tracks)).toBe(60_000);
  });

  it('pauses at the live position and resumes from it', () => {
    const playing = play(0);
    const paused = applyPlaybackCommand({
      previous: playing,
      command: { type: 'pause', recordId: RECORD },
      tracks,
      homeId: HOME,
      userId: PARTNER,
      now: at(4_000),
    });
    expect(paused).toMatchObject({ status: 'paused', positionMs: 4_000, revision: 2 });
    expect(livePosition(paused, at(10_000), tracks)).toBe(4_000);

    const resumed = applyPlaybackCommand({
      previous: paused,
      command: { type: 'resume', recordId: RECORD },
      tracks,
      homeId: HOME,
      userId: ME,
      now: at(10_000),
    });
    expect(resumed).toMatchObject({ status: 'playing', positionMs: 4_000, revision: 3 });
    expect(livePosition(resumed, at(11_000), tracks)).toBe(5_000);
  });

  it('seeks within the track and clamps to its length', () => {
    const session = applyPlaybackCommand({
      previous: play(0),
      command: { type: 'seek', recordId: RECORD, positionMs: 999_999 },
      tracks,
      homeId: HOME,
      userId: ME,
      now: at(1_000),
    });
    expect(session).toMatchObject({ status: 'playing', positionMs: 60_000 });
  });

  it('changes track and keeps playing from the start', () => {
    const session = applyPlaybackCommand({
      previous: play(10_000),
      command: { type: 'track', recordId: RECORD, trackId: A2 },
      tracks,
      homeId: HOME,
      userId: ME,
      now: at(1_000),
    });
    expect(session).toMatchObject({ trackId: A2, side: 'A', status: 'playing', positionMs: 0 });
  });

  it('flipping the side lifts the needle and cues the first track on that side', () => {
    const session = applyPlaybackCommand({
      previous: play(10_000),
      command: { type: 'side', recordId: RECORD, side: 'B' },
      tracks,
      homeId: HOME,
      userId: PARTNER,
      now: at(1_000),
    });
    expect(session).toMatchObject({ side: 'B', trackId: B1, status: 'stopped', positionMs: 0 });
  });

  it('stopping keeps where the needle was lifted', () => {
    const session = applyPlaybackCommand({
      previous: play(0),
      command: { type: 'stop', recordId: RECORD },
      tracks,
      homeId: HOME,
      userId: ME,
      now: at(3_000),
    });
    expect(session).toMatchObject({ status: 'stopped', positionMs: 3_000 });
  });

  it('keeps revisions increasing across records in the same home', () => {
    const first = play(0);
    const again = play(0, at(1_000), first);
    expect(again.revision).toBe(2);
  });

  it('requires a needle on the record before other commands', () => {
    expect(() =>
      applyPlaybackCommand({
        previous: null,
        command: { type: 'pause', recordId: RECORD },
        tracks,
        homeId: HOME,
        userId: ME,
        now: t0,
      }),
    ).toThrow(expect.objectContaining({ code: 'PLAYBACK_NOT_STARTED' }) as DomainException);
  });

  it('rejects a track that sits on the other side', () => {
    expect(() =>
      applyPlaybackCommand({
        previous: null,
        command: { type: 'play', recordId: RECORD, side: 'A', trackId: B1, positionMs: 0 },
        tracks,
        homeId: HOME,
        userId: ME,
        now: t0,
      }),
    ).toThrow(expect.objectContaining({ code: 'TRACK_NOT_ON_SIDE' }) as DomainException);
  });
});
