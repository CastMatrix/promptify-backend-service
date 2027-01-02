import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/** Optional wording when a couple picks their own split-snap prompt. */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('split_snap_sessions', 'theme_label', {
    type: DataTypes.STRING(120),
    allowNull: true,
  });
  await queryInterface.addColumn('split_snap_memories', 'theme_label', {
    type: DataTypes.STRING(120),
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('split_snap_memories', 'theme_label');
  await queryInterface.removeColumn('split_snap_sessions', 'theme_label');
};