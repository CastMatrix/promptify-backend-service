import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * One shared watch-party session per home: the picked streaming platform and
 * show title, each member's ready flag (slot A = home creator, slot B =
 * invited member), and the server countdown start both phones sync to. Rows
 * die with the home so unlinking clears the session.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('watch_party_states', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    platform: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'Netflix' },
    title: { type: DataTypes.STRING(120), allowNull: false, defaultValue: '' },
    a_ready: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    b_ready: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
    starts_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('watch_party_states');
};
