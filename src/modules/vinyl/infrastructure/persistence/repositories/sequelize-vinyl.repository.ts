import { Op, QueryTypes, type Sequelize, type Transaction, type WhereOptions } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  RecordListQuery,
  VinylRepository,
} from '@/modules/vinyl/domain/repositories/vinyl-repository';
import type {
  PlaybackSession,
  RecordSummary,
  VinylRecord,
  VinylSide,
  VinylTrack,
} from '@/modules/vinyl/domain/types';
import {
  VinylPlaybackSessionModel,
  VinylRecordModel,
  VinylTrackModel,
  type PlaybackSessionRow,
  type VinylRecordRow,
  type VinylTrackRow,
} from '@/modules/vinyl/infrastructure/persistence/models/vinyl.model';

function toRecord(row: VinylRecordRow): VinylRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    creatorId: row.creatorId,
    recipientId: row.recipientId,
    title: row.title,
    labelText: row.labelText,
    labelColor: row.labelColor,
    coverPhotoKey: row.coverPhotoKey,
    revealMessage: row.revealMessage,
    revealPhotoKey: row.revealPhotoKey,
    status: row.status,
    sentAt: row.sentAt,
    firstPlayedAt: row.firstPlayedAt,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toTrack(row: VinylTrackRow): VinylTrack {
  return {
    id: row.id,
    recordId: row.recordId,
    side: row.side,
    position: row.position,
    title: row.title,
    audioKey: row.audioKey,
    durationMs: row.durationMs,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toSession(row: PlaybackSessionRow): PlaybackSession {
  return {
    homeId: row.homeId,
    recordId: row.recordId,
    side: row.side,
    trackId: row.trackId,
    status: row.status,
    positionMs: row.positionMs,
    startedAt: row.startedAt,
    revision: row.revision,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
  };
}

function lockOf(transaction: Transaction | undefined, lock: boolean | undefined) {
  if (!lock || !transaction) {
    return undefined;
  }
  return transaction.LOCK.UPDATE;
}

function boxFilter(query: RecordListQuery): WhereOptions<VinylRecordRow> {
  const received = { recipientId: query.userId, status: 'sent' as const };
  const sent = { creatorId: query.userId };
  if (query.box === 'received') {
    return { homeId: query.homeId, ...received };
  }
  if (query.box === 'sent') {
    return { homeId: query.homeId, ...sent };
  }
  return { homeId: query.homeId, [Op.or]: [received, sent] };
}

export class SequelizeVinylRepository implements VinylRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async insertRecord(record: VinylRecord, ctx?: PersistenceContext): Promise<void> {
    await VinylRecordModel.create({ ...record }, { transaction: unwrapTransaction(ctx) });
  }

  async saveRecord(record: VinylRecord, ctx?: PersistenceContext): Promise<void> {
    await VinylRecordModel.update(
      {
        recipientId: record.recipientId,
        title: record.title,
        labelText: record.labelText,
        labelColor: record.labelColor,
        coverPhotoKey: record.coverPhotoKey,
        revealMessage: record.revealMessage,
        revealPhotoKey: record.revealPhotoKey,
        status: record.status,
        sentAt: record.sentAt,
        firstPlayedAt: record.firstPlayedAt,
        completedAt: record.completedAt,
        updatedAt: record.updatedAt,
      },
      { where: { id: record.id }, transaction: unwrapTransaction(ctx) },
    );
  }

  async findRecord(
    homeId: string,
    recordId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<VinylRecord | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await VinylRecordModel.findOne({
      where: { id: recordId, homeId },
      transaction,
      lock: lockOf(transaction, lock),
    });
    return row ? toRecord(row) : null;
  }

  async deleteRecord(recordId: string, ctx?: PersistenceContext): Promise<void> {
    await VinylRecordModel.destroy({
      where: { id: recordId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async listRecords(
    query: RecordListQuery,
    ctx?: PersistenceContext,
  ): Promise<{ items: RecordSummary[]; total: number }> {
    const transaction = unwrapTransaction(ctx);
    const result = await VinylRecordModel.findAndCountAll({
      where: boxFilter(query),
      order: [
        [
          this.sequelize.fn(
            'COALESCE',
            this.sequelize.col('sent_at'),
            this.sequelize.col('updated_at'),
          ),
          'DESC',
        ],
        ['id', 'ASC'],
      ],
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
      transaction,
    });
    const ids = result.rows.map((row) => row.id);
    const totals =
      ids.length === 0
        ? []
        : await this.sequelize.query<{ record_id: string; track_count: string; total_ms: string }>(
            `SELECT record_id, COUNT(*) AS track_count, COALESCE(SUM(duration_ms), 0) AS total_ms
             FROM vinyl_tracks WHERE record_id IN (:ids) GROUP BY record_id`,
            { replacements: { ids }, transaction, type: QueryTypes.SELECT },
          );
    const byRecord = new Map(totals.map((row) => [row.record_id, row]));
    return {
      items: result.rows.map((row) => {
        const total = byRecord.get(row.id);
        return {
          record: toRecord(row),
          trackCount: total ? Number(total.track_count) : 0,
          totalDurationMs: total ? Number(total.total_ms) : 0,
        };
      }),
      total: result.count,
    };
  }

  async listTracks(recordId: string, ctx?: PersistenceContext): Promise<VinylTrack[]> {
    const rows = await VinylTrackModel.findAll({
      where: { recordId },
      order: [
        ['side', 'ASC'],
        ['position', 'ASC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => toTrack(row));
  }

  async insertTrack(track: VinylTrack, ctx?: PersistenceContext): Promise<void> {
    await VinylTrackModel.create({ ...track }, { transaction: unwrapTransaction(ctx) });
  }

  async saveTracks(tracks: VinylTrack[], ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    for (const track of tracks) {
      await VinylTrackModel.update(
        { position: track.position, title: track.title, updatedAt: track.updatedAt },
        { where: { id: track.id }, transaction },
      );
    }
  }

  async deleteTrack(recordId: string, trackId: string, ctx?: PersistenceContext): Promise<void> {
    await VinylTrackModel.destroy({
      where: { id: trackId, recordId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async countTracks(recordId: string, side: VinylSide, ctx?: PersistenceContext): Promise<number> {
    return VinylTrackModel.count({
      where: { recordId, side },
      transaction: unwrapTransaction(ctx),
    });
  }

  async findSession(
    homeId: string,
    ctx?: PersistenceContext,
    lock?: boolean,
  ): Promise<PlaybackSession | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await VinylPlaybackSessionModel.findOne({
      where: { homeId },
      transaction,
      lock: lockOf(transaction, lock),
    });
    return row ? toSession(row) : null;
  }

  async saveSession(session: PlaybackSession, ctx?: PersistenceContext): Promise<void> {
    await this.sequelize.query(
      `INSERT INTO vinyl_playback_sessions
         (home_id, record_id, side, track_id, status, position_ms, started_at, revision,
          updated_by, created_at, updated_at)
       VALUES
         (:homeId, :recordId, :side, :trackId, :status, :positionMs, :startedAt, :revision,
          :updatedBy, :updatedAt, :updatedAt)
       ON CONFLICT (home_id) DO UPDATE SET
         record_id = EXCLUDED.record_id,
         side = EXCLUDED.side,
         track_id = EXCLUDED.track_id,
         status = EXCLUDED.status,
         position_ms = EXCLUDED.position_ms,
         started_at = EXCLUDED.started_at,
         revision = EXCLUDED.revision,
         updated_by = EXCLUDED.updated_by,
         updated_at = EXCLUDED.updated_at`,
      {
        replacements: {
          homeId: session.homeId,
          recordId: session.recordId,
          side: session.side,
          trackId: session.trackId,
          status: session.status,
          positionMs: session.positionMs,
          startedAt: session.startedAt,
          revision: session.revision,
          updatedBy: session.updatedBy,
          updatedAt: session.updatedAt,
        },
        transaction: unwrapTransaction(ctx),
      },
    );
  }

  async listRecordsByHomeId(homeId: string, ctx?: PersistenceContext): Promise<VinylRecord[]> {
    const rows = await VinylRecordModel.findAll({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => toRecord(row));
  }

  async countRecords(homeId: string, ctx?: PersistenceContext): Promise<number> {
    return VinylRecordModel.count({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async lockHomeForWrite(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:homeId))', {
      replacements: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async deleteSessionByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    await VinylPlaybackSessionModel.destroy({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
  }
}
