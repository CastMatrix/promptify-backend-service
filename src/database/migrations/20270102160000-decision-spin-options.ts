import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/** Snapshot of every idea that was on the wheel when a spin settled. */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('decision_spin_events', 'options', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('decision_spin_events', 'options');
};
