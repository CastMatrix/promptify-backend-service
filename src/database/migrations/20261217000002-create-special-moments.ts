import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Special moments per home plus couple-made occasion types. A moment keeps
 * an emoji, a title, an optional note, the day it happened and an optional
 * photo/video; its occasion label is snapshotted at save time so moments
 * survive custom occasion deletions. Rows die with the home.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('custom_occasions', {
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
    created_by_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    emoji: { type: DataTypes.STRING(32), allowNull: false },
    label: { type: DataTypes.STRING(80), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('custom_occasions', ['home_id']);
  await queryInterface.addIndex('custom_occasions', ['created_by_user_id']);

  await queryInterface.createTable('special_moments', {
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
    emoji: { type: DataTypes.STRING(32), allowNull: false },
    title: { type: DataTypes.STRING(200), allowNull: false },
    note: { type: DataTypes.TEXT, allowNull: true },
    occasion_ref: { type: DataTypes.STRING(64), allowNull: false },
    occasion_label: { type: DataTypes.STRING(160), allowNull: false },
    occurred_at: { type: DataTypes.DATE, allowNull: false },
    media_key: { type: DataTypes.STRING(512), allowNull: true },
    media_type: { type: DataTypes.STRING(16), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('special_moments', ['home_id']);
  await queryInterface.addIndex('special_moments', ['author_user_id']);
  await queryInterface.addIndex('special_moments', ['occurred_at']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('special_moments');
  await queryInterface.dropTable('custom_occasions');
};
