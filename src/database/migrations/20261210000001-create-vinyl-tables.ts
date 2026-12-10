import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Vinyl records a partner makes for the other: voice tracks on sides A and B,
 * a label, and an optional hidden message revealed at the end.
 * vinyl_playback_sessions holds one row per home: the shared turntable both phones sync to.
 * Audio and photos live in object storage; these tables keep only the keys.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('vinyl_records', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    creator_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    recipient_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    title: { type: DataTypes.STRING(60), allowNull: false },
    label_text: { type: DataTypes.STRING(40), allowNull: true },
    label_color: { type: DataTypes.STRING(7), allowNull: false },
    cover_photo_key: { type: DataTypes.STRING(200), allowNull: true },
    reveal_message: { type: DataTypes.STRING(500), allowNull: true },
    reveal_photo_key: { type: DataTypes.STRING(200), allowNull: true },
    status: { type: DataTypes.STRING(10), allowNull: false },
    sent_at: { type: DataTypes.DATE, allowNull: true },
    first_played_at: { type: DataTypes.DATE, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE vinyl_records
    ADD CONSTRAINT vinyl_records_status_check CHECK (status IN ('draft', 'sent')),
    ADD CONSTRAINT vinyl_records_label_color_check CHECK (label_color ~ '^#[0-9A-F]{6}$'),
    ADD CONSTRAINT vinyl_records_sent_check CHECK (
      status = 'draft' OR (recipient_id IS NOT NULL AND sent_at IS NOT NULL)
    )
  `);
  await queryInterface.addIndex('vinyl_records', ['home_id', 'status', 'updated_at'], {
    name: 'vinyl_records_home_status_updated_idx',
  });
  await queryInterface.addIndex('vinyl_records', ['recipient_id', 'sent_at'], {
    name: 'vinyl_records_recipient_sent_idx',
  });
  await queryInterface.addIndex('vinyl_records', ['creator_id', 'updated_at'], {
    name: 'vinyl_records_creator_updated_idx',
  });

  await queryInterface.createTable('vinyl_tracks', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    record_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'vinyl_records', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    side: { type: DataTypes.STRING(1), allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    title: { type: DataTypes.STRING(60), allowNull: false },
    audio_key: { type: DataTypes.STRING(200), allowNull: false, unique: true },
    duration_ms: { type: DataTypes.INTEGER, allowNull: false },
    content_type: { type: DataTypes.STRING(40), allowNull: false },
    size_bytes: { type: DataTypes.INTEGER, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE vinyl_tracks
    ADD CONSTRAINT vinyl_tracks_side_check CHECK (side IN ('A', 'B')),
    ADD CONSTRAINT vinyl_tracks_position_check CHECK (position BETWEEN 1 AND 4),
    ADD CONSTRAINT vinyl_tracks_duration_check CHECK (duration_ms > 0 AND duration_ms <= 600000),
    ADD CONSTRAINT vinyl_tracks_position_uniq UNIQUE (record_id, side, position)
      DEFERRABLE INITIALLY DEFERRED
  `);

  await queryInterface.createTable('vinyl_playback_sessions', {
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    record_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'vinyl_records', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    side: { type: DataTypes.STRING(1), allowNull: false },
    track_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'vinyl_tracks', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    status: { type: DataTypes.STRING(10), allowNull: false },
    position_ms: { type: DataTypes.INTEGER, allowNull: false },
    started_at: { type: DataTypes.DATE, allowNull: false },
    revision: { type: DataTypes.INTEGER, allowNull: false },
    updated_by: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE vinyl_playback_sessions
    ADD CONSTRAINT vinyl_playback_sessions_side_check CHECK (side IN ('A', 'B')),
    ADD CONSTRAINT vinyl_playback_sessions_status_check
      CHECK (status IN ('playing', 'paused', 'stopped')),
    ADD CONSTRAINT vinyl_playback_sessions_position_check CHECK (position_ms >= 0)
  `);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('vinyl_playback_sessions');
  await queryInterface.dropTable('vinyl_tracks');
  await queryInterface.dropTable('vinyl_records');
};
