import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Time capsules per home: one partner seals a letter or photo that unlocks
 * at a chosen future date. The author may re-read their own capsule any time;
 * the other member only sees the content once the unlock time passes. Rows
 * die with the home so unlinking deletes every sealed letter.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('time_capsules', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    author_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    title: { type: DataTypes.STRING(200), allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: true },
    media_key: { type: DataTypes.STRING(512), allowNull: true },
    media_type: { type: DataTypes.STRING(16), allowNull: false },
    unlock_at: { type: DataTypes.DATE, allowNull: false },
    opened_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('time_capsules', ['home_id']);
  await queryInterface.addIndex('time_capsules', ['author_user_id']);
  await queryInterface.addIndex('time_capsules', ['unlock_at']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('time_capsules');
};
