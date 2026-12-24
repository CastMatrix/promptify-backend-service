import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Our Little Dreams: one implicit wishlist per home. Wishes, media,
 * reactions, comments, status history, mutual matches, and surprise
 * plans all die with the home. Soft-deleted wishes keep their history.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('wishes', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    created_by: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    category: { type: DataTypes.STRING(16), allowNull: false },
    ownership: { type: DataTypes.STRING(16), allowNull: false },
    visibility: { type: DataTypes.STRING(16), allowNull: false },
    priority: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'someday' },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'dreamed' },
    target_date: { type: DataTypes.DATEONLY, allowNull: true },
    estimated_budget: { type: DataTypes.INTEGER, allowNull: true },
    currency: { type: DataTypes.STRING(8), allowNull: true },
    location: { type: DataTypes.STRING(120), allowNull: true },
    personal_note: { type: DataTypes.STRING(280), allowNull: true },
    cover_key: { type: DataTypes.STRING(512), allowNull: true },
    planned_at: { type: DataTypes.DATE, allowNull: true },
    memory_id: { type: DataTypes.UUID, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    deleted_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('wishes', ['home_id', 'deleted_at']);
  await queryInterface.addIndex('wishes', ['home_id', 'status']);

  await queryInterface.createTable('wish_media', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    wish_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'wishes', key: 'id' },
      onDelete: 'CASCADE',
    },
    media_key: { type: DataTypes.STRING(512), allowNull: false },
    uploaded_by: { type: DataTypes.UUID, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });

  await queryInterface.createTable('wish_reactions', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    wish_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'wishes', key: 'id' },
      onDelete: 'CASCADE',
    },
    user_id: { type: DataTypes.UUID, allowNull: false },
    reaction: { type: DataTypes.STRING(16), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('wish_reactions', ['wish_id', 'user_id'], { unique: true });

  await queryInterface.createTable('wish_comments', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    wish_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'wishes', key: 'id' },
      onDelete: 'CASCADE',
    },
    user_id: { type: DataTypes.UUID, allowNull: false },
    body: { type: DataTypes.STRING(280), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });

  await queryInterface.createTable('wish_status_history', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    wish_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'wishes', key: 'id' },
      onDelete: 'CASCADE',
    },
    changed_by: { type: DataTypes.UUID, allowNull: false },
    previous_status: { type: DataTypes.STRING(16), allowNull: true },
    new_status: { type: DataTypes.STRING(16), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });

  await queryInterface.createTable('wish_matches', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    first_wish_id: { type: DataTypes.UUID, allowNull: false },
    second_wish_id: { type: DataTypes.UUID, allowNull: false },
    similarity: { type: DataTypes.FLOAT, allowNull: false },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'pending' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('wish_matches', ['first_wish_id', 'second_wish_id'], {
    unique: true,
  });

  await queryInterface.createTable('wish_surprises', {
    wish_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'wishes', key: 'id' },
      onDelete: 'CASCADE',
    },
    planner_user_id: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.STRING(16), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('wish_surprises');
  await queryInterface.dropTable('wish_matches');
  await queryInterface.dropTable('wish_status_history');
  await queryInterface.dropTable('wish_comments');
  await queryInterface.dropTable('wish_reactions');
  await queryInterface.dropTable('wish_media');
  await queryInterface.dropTable('wishes');
};
