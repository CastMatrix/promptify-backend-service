import { DataTypes, Model, type Sequelize } from 'sequelize';
import type { PlaybackStatus, RecordStatus, VinylSide } from '@/modules/vinyl/domain/types';

export interface VinylRecordRow {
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

export class VinylRecordModel
  extends Model<VinylRecordRow, VinylRecordRow>
  implements VinylRecordRow
{
  declare id: string;
  declare homeId: string;
  declare creatorId: string;
  declare recipientId: string | null;
  declare title: string;
  declare labelText: string | null;
  declare labelColor: string;
  declare coverPhotoKey: string | null;
  declare revealMessage: string | null;
  declare revealPhotoKey: string | null;
  declare status: RecordStatus;
  declare sentAt: Date | null;
  declare firstPlayedAt: Date | null;
  declare completedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface VinylTrackRow {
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

export class VinylTrackModel extends Model<VinylTrackRow, VinylTrackRow> implements VinylTrackRow {
  declare id: string;
  declare recordId: string;
  declare side: VinylSide;
  declare position: number;
  declare title: string;
  declare audioKey: string;
  declare durationMs: number;
  declare contentType: string;
  declare sizeBytes: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface PlaybackSessionRow {
  homeId: string;
  recordId: string;
  side: VinylSide;
  trackId: string | null;
  status: PlaybackStatus;
  positionMs: number;
  startedAt: Date;
  revision: number;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export class VinylPlaybackSessionModel
  extends Model<PlaybackSessionRow, PlaybackSessionRow>
  implements PlaybackSessionRow
{
  declare homeId: string;
  declare recordId: string;
  declare side: VinylSide;
  declare trackId: string | null;
  declare status: PlaybackStatus;
  declare positionMs: number;
  declare startedAt: Date;
  declare revision: number;
  declare updatedBy: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initVinylModels(sequelize: Sequelize): void {
  VinylRecordModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false },
      creatorId: { type: DataTypes.UUID, allowNull: false },
      recipientId: { type: DataTypes.UUID, allowNull: true },
      title: { type: DataTypes.STRING(60), allowNull: false },
      labelText: { type: DataTypes.STRING(40), allowNull: true },
      labelColor: { type: DataTypes.STRING(7), allowNull: false },
      coverPhotoKey: { type: DataTypes.STRING(200), allowNull: true },
      revealMessage: { type: DataTypes.STRING(500), allowNull: true },
      revealPhotoKey: { type: DataTypes.STRING(200), allowNull: true },
      status: { type: DataTypes.STRING(10), allowNull: false },
      sentAt: { type: DataTypes.DATE, allowNull: true },
      firstPlayedAt: { type: DataTypes.DATE, allowNull: true },
      completedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'vinyl_records', modelName: 'VinylRecord', underscored: true },
  );

  VinylTrackModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      recordId: { type: DataTypes.UUID, allowNull: false },
      side: { type: DataTypes.STRING(1), allowNull: false },
      position: { type: DataTypes.INTEGER, allowNull: false },
      title: { type: DataTypes.STRING(60), allowNull: false },
      audioKey: { type: DataTypes.STRING(200), allowNull: false },
      durationMs: { type: DataTypes.INTEGER, allowNull: false },
      contentType: { type: DataTypes.STRING(40), allowNull: false },
      sizeBytes: { type: DataTypes.INTEGER, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'vinyl_tracks', modelName: 'VinylTrack', underscored: true },
  );

  VinylPlaybackSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      recordId: { type: DataTypes.UUID, allowNull: false },
      side: { type: DataTypes.STRING(1), allowNull: false },
      trackId: { type: DataTypes.UUID, allowNull: true },
      status: { type: DataTypes.STRING(10), allowNull: false },
      positionMs: { type: DataTypes.INTEGER, allowNull: false },
      startedAt: { type: DataTypes.DATE, allowNull: false },
      revision: { type: DataTypes.INTEGER, allowNull: false },
      updatedBy: { type: DataTypes.UUID, allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
    },
    {
      sequelize,
      tableName: 'vinyl_playback_sessions',
      modelName: 'VinylPlaybackSession',
      underscored: true,
    },
  );
}
