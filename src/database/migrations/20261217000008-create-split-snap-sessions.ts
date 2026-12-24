import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Split-snap: one live BeReal-style window per home. Either partner opens
 * a two-minute window; each phone then captures a rear photo and a front
 * selfie, uploads them to object storage, and submits the two media keys.
 * Partner photos stay hidden until both have posted or the window ends.
 * Session rows die with the home.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('split_snap_sessions', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
    window_started_at: { type: DataTypes.DATE, allowNull: true },
    window_ends_at: { type: DataTypes.DATE, allowNull: true },
    started_by_user_id: { type: DataTypes.UUID, allowNull: true },
    a_front_key: { type: DataTypes.STRING(512), allowNull: true },
    a_back_key: { type: DataTypes.STRING(512), allowNull: true },
    a_submitted_at: { type: DataTypes.DATE, allowNull: true },
    b_front_key: { type: DataTypes.STRING(512), allowNull: true },
    b_back_key: { type: DataTypes.STRING(512), allowNull: true },
    b_submitted_at: { type: DataTypes.DATE, allowNull: true },
    rounds_played: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('split_snap_sessions');
};
