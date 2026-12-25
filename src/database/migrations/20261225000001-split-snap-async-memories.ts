import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Split Snap becomes one photo per partner, with no capture clock.
 * Completed pairs are kept as shared memories, and each partner can
 * save favourites into a personal vault.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('split_snap_sessions', 'theme_id', {
    type: DataTypes.STRING(32),
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_sessions', 'challenge_date', {
    type: DataTypes.DATEONLY,
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_sessions', 'a_media_key', {
    type: DataTypes.STRING(512),
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_sessions', 'b_media_key', {
    type: DataTypes.STRING(512),
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_sessions', 'a_camera', {
    type: DataTypes.STRING(8),
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_sessions', 'b_camera', {
    type: DataTypes.STRING(8),
    allowNull: true,
  });

  await queryInterface.createTable('split_snap_memories', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    theme_id: { type: DataTypes.STRING(32), allowNull: false },
    challenge_date: { type: DataTypes.DATEONLY, allowNull: false },
    a_media_key: { type: DataTypes.STRING(512), allowNull: false },
    a_camera: { type: DataTypes.STRING(8), allowNull: false },
    b_media_key: { type: DataTypes.STRING(512), allowNull: false },
    b_camera: { type: DataTypes.STRING(8), allowNull: false },
    revealed_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('split_snap_memories', ['home_id', 'revealed_at']);

  await queryInterface.createTable('split_snap_vault', {
    memory_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'split_snap_memories', key: 'id' },
      onDelete: 'CASCADE',
    },
    user_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('split_snap_vault', ['user_id']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('split_snap_vault');
  await queryInterface.dropTable('split_snap_memories');
  await queryInterface.removeColumn('split_snap_sessions', 'b_camera');
  await queryInterface.removeColumn('split_snap_sessions', 'a_camera');
  await queryInterface.removeColumn('split_snap_sessions', 'b_media_key');
  await queryInterface.removeColumn('split_snap_sessions', 'a_media_key');
  await queryInterface.removeColumn('split_snap_sessions', 'challenge_date');
  await queryInterface.removeColumn('split_snap_sessions', 'theme_id');
};
