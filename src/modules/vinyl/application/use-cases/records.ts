import { randomUUID } from 'node:crypto';
import { AuthorizationError, ConflictError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import { toPaginationMeta, type Paginated } from '@/shared/application/services/pagination';
import { canEdit } from '@/modules/vinyl/domain/policy';
import { MAX_RECORDS_PER_HOME } from '@/modules/vinyl/domain/rules';
import type { VinylRecord } from '@/modules/vinyl/domain/types';
import type {
  RecordBox,
  VinylRepository,
} from '@/modules/vinyl/domain/repositories/vinyl-repository';
import type { HomeDirectory } from '@/modules/vinyl/application/ports';
import type {
  RecordPresenter,
  RecordSummaryView,
  RecordView,
} from '@/modules/vinyl/application/views';
import {
  deleteQuietly,
  requireMembership,
  requireVisibleRecord,
  verifyMedia,
} from '@/modules/vinyl/application/access';

export interface RecordDependencies {
  unitOfWork: UnitOfWork;
  records: VinylRepository;
  directory: HomeDirectory;
  storage: ObjectStorage;
  presenter: RecordPresenter;
}

export interface RecordFields {
  title: string;
  labelColor: string;
  labelText?: string | null;
  coverPhotoKey?: string | null;
  revealMessage?: string | null;
  revealPhotoKey?: string | null;
}

function blankToNull(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function verifyPhotos(
  dependencies: RecordDependencies,
  homeId: string,
  fields: Partial<RecordFields>,
): Promise<void> {
  if (fields.coverPhotoKey) {
    await verifyMedia({
      storage: dependencies.storage,
      key: fields.coverPhotoKey,
      homeId,
      purpose: 'cover-photo',
    });
  }
  if (fields.revealPhotoKey) {
    await verifyMedia({
      storage: dependencies.storage,
      key: fields.revealPhotoKey,
      homeId,
      purpose: 'reveal-photo',
    });
  }
}

export class CreateRecord {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: { userId: string; now?: Date } & RecordFields): Promise<RecordView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    await verifyPhotos(this.dependencies, membership.homeId, input);
    const record: VinylRecord = {
      id: randomUUID(),
      homeId: membership.homeId,
      creatorId: input.userId,
      recipientId: null,
      title: input.title.trim(),
      labelText: blankToNull(input.labelText) ?? null,
      labelColor: input.labelColor.toUpperCase(),
      coverPhotoKey: input.coverPhotoKey ?? null,
      revealMessage: blankToNull(input.revealMessage) ?? null,
      revealPhotoKey: input.revealPhotoKey ?? null,
      status: 'draft',
      sentAt: null,
      firstPlayedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      // Serialize per home so two partners creating at the same moment
      // cannot both pass the count check and exceed the cap.
      await this.dependencies.records.lockHomeForWrite(membership.homeId, ctx);
      const existing = await this.dependencies.records.countRecords(membership.homeId, ctx);
      if (existing >= MAX_RECORDS_PER_HOME) {
        throw new ConflictError(
          `A couple can keep up to ${MAX_RECORDS_PER_HOME} records. Delete one to make a new record.`,
        );
      }
      await this.dependencies.records.insertRecord(record, ctx);
    });
    return this.dependencies.presenter.detail(record, [], input.userId);
  }
}

export class UpdateRecord {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: {
    userId: string;
    recordId: string;
    patch: Partial<RecordFields>;
    now?: Date;
  }): Promise<RecordView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    await verifyPhotos(this.dependencies, membership.homeId, input.patch);
    const { next, replaced, tracks } = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await requireVisibleRecord({
        records: this.dependencies.records,
        homeId: membership.homeId,
        recordId: input.recordId,
        userId: input.userId,
        ctx,
        lock: true,
      });
      if (!canEdit(current, input.userId)) {
        throw new ConflictError('Only the person who made this record can edit it');
      }
      const patch = input.patch;
      const updated: VinylRecord = {
        ...current,
        ...(patch.title === undefined ? {} : { title: patch.title.trim() }),
        ...(patch.labelColor === undefined ? {} : { labelColor: patch.labelColor.toUpperCase() }),
        ...(patch.labelText === undefined
          ? {}
          : { labelText: blankToNull(patch.labelText) ?? null }),
        ...(patch.coverPhotoKey === undefined ? {} : { coverPhotoKey: patch.coverPhotoKey }),
        ...(patch.revealMessage === undefined
          ? {}
          : { revealMessage: blankToNull(patch.revealMessage) ?? null }),
        ...(patch.revealPhotoKey === undefined ? {} : { revealPhotoKey: patch.revealPhotoKey }),
        updatedAt: now,
      };
      await this.dependencies.records.saveRecord(updated, ctx);
      const oldKeys = [
        current.coverPhotoKey !== updated.coverPhotoKey ? current.coverPhotoKey : null,
        current.revealPhotoKey !== updated.revealPhotoKey ? current.revealPhotoKey : null,
      ];
      return {
        next: updated,
        replaced: oldKeys,
        tracks: await this.dependencies.records.listTracks(updated.id, ctx),
      };
    });
    await deleteQuietly(this.dependencies.storage, replaced);
    return this.dependencies.presenter.detail(next, tracks, input.userId);
  }
}

export class DeleteRecord {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: { userId: string; recordId: string }): Promise<void> {
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const keys = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const record = await requireVisibleRecord({
        records: this.dependencies.records,
        homeId: membership.homeId,
        recordId: input.recordId,
        userId: input.userId,
        ctx,
        lock: true,
      });
      if (record.creatorId !== input.userId) {
        throw new AuthorizationError('Only the person who made this record can delete it');
      }
      const tracks = await this.dependencies.records.listTracks(record.id, ctx);
      await this.dependencies.records.deleteRecord(record.id, ctx);
      return [
        record.coverPhotoKey,
        record.revealPhotoKey,
        ...tracks.map((track) => track.audioKey),
      ];
    });
    await deleteQuietly(this.dependencies.storage, keys);
  }
}

export class ListRecords {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: {
    userId: string;
    box: RecordBox;
    page: number;
    limit: number;
  }): Promise<Paginated<RecordSummaryView>> {
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const page = await this.dependencies.records.listRecords({
      homeId: membership.homeId,
      userId: input.userId,
      box: input.box,
      page: input.page,
      limit: input.limit,
    });
    return {
      items: await Promise.all(
        page.items.map((item) => this.dependencies.presenter.summary(item, input.userId)),
      ),
      pagination: toPaginationMeta(input.page, input.limit, page.total),
    };
  }
}

export class GetRecord {
  constructor(private readonly dependencies: RecordDependencies) {}

  async execute(input: { userId: string; recordId: string }): Promise<RecordView> {
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const record = await requireVisibleRecord({
      records: this.dependencies.records,
      homeId: membership.homeId,
      recordId: input.recordId,
      userId: input.userId,
    });
    const tracks = await this.dependencies.records.listTracks(record.id);
    return this.dependencies.presenter.detail(record, tracks, input.userId);
  }
}
