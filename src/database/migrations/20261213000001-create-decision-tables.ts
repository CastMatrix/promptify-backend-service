import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Decision roulette per home: each partner adds secret ideas (titles stay
 * hidden from the other until the wheel lands on them), and one small state
 * row carries the ask/accept ceremony plus the latest spin result. Both
 * tables die with the home so deleting the link deletes every trace.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('decision_ideas', {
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
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    title: { type: DataTypes.STRING(200), allowNull: false },
    revealed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('decision_ideas', ['home_id']);
  await queryInterface.addIndex('decision_ideas', ['user_id']);

  await queryInterface.createTable('decision_states', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    pending_kind: { type: DataTypes.STRING(16), allowNull: true },
    pending_by_user_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
    },
    accepted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    last_winner_idea_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'decision_ideas', key: 'id' },
      onDelete: 'SET NULL',
    },
    spin_round: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('decision_states');
  await queryInterface.dropTable('decision_ideas');
};
