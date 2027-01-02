import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/** Append-only log of every settled decision-roulette spin. */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('decision_spin_events', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    spin_round: { type: DataTypes.INTEGER, allowNull: false },
    winner_idea_id: { type: DataTypes.UUID, allowNull: false },
    winner_user_id: { type: DataTypes.UUID, allowNull: false },
    winner_title: { type: DataTypes.STRING(200), allowNull: false },
    spun_by_user_id: { type: DataTypes.UUID, allowNull: false },
    settled_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('decision_spin_events', ['home_id', 'settled_at']);
  await queryInterface.addConstraint('decision_spin_events', {
    fields: ['home_id', 'spin_round'],
    type: 'unique',
    name: 'decision_spin_events_home_round_unique',
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('decision_spin_events');
};