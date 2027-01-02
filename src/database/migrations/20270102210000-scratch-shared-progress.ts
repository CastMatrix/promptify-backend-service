import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Shared scratch-off progress: each partner's contribution plus a compact
 * cell mask so both phones can restore the same rubbed foil after reopen.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('scratch_sessions', 'creator_scratch_percent', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('scratch_sessions', 'invited_scratch_percent', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('scratch_sessions', 'scratch_mask', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('scratch_sessions', 'scratch_mask');
  await queryInterface.removeColumn('scratch_sessions', 'invited_scratch_percent');
  await queryInterface.removeColumn('scratch_sessions', 'creator_scratch_percent');
};
