import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * FCM registration tokens per user. A token belongs to one user at a time:
 * signing in on a shared phone moves the token to the new account.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('push_devices', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    token: { type: DataTypes.STRING(512), allowNull: false, unique: true },
    platform: { type: DataTypes.STRING(10), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE push_devices
    ADD CONSTRAINT push_devices_platform_check CHECK (platform IN ('android', 'ios'))
  `);
  await queryInterface.addIndex('push_devices', ['user_id'], { name: 'push_devices_user_idx' });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('push_devices');
};
