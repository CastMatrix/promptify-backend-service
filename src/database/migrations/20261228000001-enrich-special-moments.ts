import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Special moments gain a category, a visual template, a place, stickers and a
 * gallery. Each partner's favourite, reaction and comment live in their own
 * row so the two phones never overwrite each other. Additive only: existing
 * moments keep their single attachment in media_key / media_type.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('special_moments', 'category', {
    type: DataTypes.STRING(24),
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'template', {
    type: DataTypes.STRING(16),
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'location_name', {
    type: DataTypes.STRING(160),
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'stickers', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
  await queryInterface.addColumn('special_moments', 'gallery', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });

  await queryInterface.createTable('special_moment_responses', {
    moment_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'special_moments', key: 'id' },
      onDelete: 'CASCADE',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      primaryKey: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    favorite: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    reaction: { type: DataTypes.STRING(32), allowNull: true },
    comment: { type: DataTypes.STRING(500), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('special_moment_responses', ['user_id']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('special_moment_responses');
  await queryInterface.removeColumn('special_moments', 'gallery');
  await queryInterface.removeColumn('special_moments', 'stickers');
  await queryInterface.removeColumn('special_moments', 'location_name');
  await queryInterface.removeColumn('special_moments', 'template');
  await queryInterface.removeColumn('special_moments', 'category');
};
