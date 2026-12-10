import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import { canEdit } from '@/modules/vinyl/domain/policy';
import {
  MAX_TRACK_DURATION_MS,
  MAX_TRACKS_PER_SIDE,
  normalizeContentType,
} from '@/modules/vinyl/domain/rules';
import type { VinylSide, VinylTrack } from '@/modules/vinyl/domain/types';
import type { RecordView } from '@/modules/vinyl/application/views';
import {
  deleteQuietly,
  requireMembership,
  requireVisibleRecord,
  verifyMedia,
} from '@/modules/vinyl/application/access';
import type { RecordDependencies } from '@/modules/vinyl/application/use-cases/records';

export class AddTrack {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: {
    userId: string;
    recordId: string;
    side: VinylSide;
    title: string;
    audioKey: string;
    durationMs: number;
    now?: Date;
  }): Promise<RecordView> {
    const now = input.now ?? new Date();
    if (input.durationMs < 1000 || input.durationMs > MAX_TRACK_DURATION_MS) {
      throw new ValidationError('Request validation failed', [
        {
          path: 'body.durationMs',
          message: `Voice messages run from 1 second to ${MAX_TRACK_DURATION_MS / 60000} minutes`,
        },
      ]);
    }
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const stored = await verifyMedia({
      storage: this.dependencies.storage,
      key: input.audioKey,
      homeId: membership.homeId,
      purpose: 'track-audio',
    });

    const { record, tracks } = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await requireVisibleRecord({
        records: this.dependencies.records,
        homeId: membership.homeId,
        recordId: input.recordId,
        userId: input.userId,
        ctx,
        lock: true,
      });
      if (!canEdit(current, input.userId)) {
        throw new ConflictError('Only the person who made this record can add tracks');
      }
      const existing = await this.dependencies.records.listTracks(current.id, ctx);
      const onSide = existing.filter((track) => track.side === input.side);
      if (onSide.length >= MAX_TRACKS_PER_SIDE) {
        throw new ConflictError(`Side ${input.side} holds up to ${MAX_TRACKS_PER_SIDE} tracks`);
      }
      if (existing.some((track) => track.audioKey === input.audioKey)) {
        throw new ConflictError('That recording is already on this record');
      }
      const track: VinylTrack = {
        id: randomUUID(),
        recordId: current.id,
        side: input.side,
        position: onSide.reduce((max, item) => Math.max(max, item.position), 0) + 1,
        title: input.title.trim(),
        audioKey: input.audioKey,
        durationMs: Math.round(input.durationMs),
        contentType: normalizeContentType(stored.contentType ?? 'audio/mp4'),
        sizeBytes: stored.sizeBytes,
        createdAt: now,
        updatedAt: now,
      };
      await this.dependencies.records.insertTrack(track, ctx);
      const touched = { ...current, updatedAt: now };
      await this.dependencies.records.saveRecord(touched, ctx);
      return { record: touched, tracks: [...existing, track] };
    });
    return this.dependencies.presenter.detail(record, tracks, input.userId);
  }
}

export class RemoveTrack {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: {
    userId: string;
    recordId: string;
    trackId: string;
    now?: Date;
  }): Promise<RecordView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const result = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await requireVisibleRecord({
        records: this.dependencies.records,
        homeId: membership.homeId,
        recordId: input.recordId,
        userId: input.userId,
        ctx,
        lock: true,
      });
      if (!canEdit(current, input.userId)) {
        throw new ConflictError('Tracks can only be removed before the record is sent');
      }
      const existing = await this.dependencies.records.listTracks(current.id, ctx);
      const removed = existing.find((track) => track.id === input.trackId);
      if (!removed) {
        throw new NotFoundError('Track not found');
      }
      await this.dependencies.records.deleteTrack(current.id, removed.id, ctx);
      const renumbered = existing
        .filter((track) => track.side === removed.side && track.id !== removed.id)
        .sort((left, right) => left.position - right.position)
        .map((track, index) => ({ ...track, position: index + 1, updatedAt: now }));
      await this.dependencies.records.saveTracks(renumbered, ctx);
      const touched = { ...current, updatedAt: now };
      await this.dependencies.records.saveRecord(touched, ctx);
      const others = existing.filter(
        (track) => track.side !== removed.side && track.id !== removed.id,
      );
      return { record: touched, tracks: [...others, ...renumbered], audioKey: removed.audioKey };
    });
    await deleteQuietly(this.dependencies.storage, [result.audioKey]);
    return this.dependencies.presenter.detail(result.record, result.tracks, input.userId);
  }
}
