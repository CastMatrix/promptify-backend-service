import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Signed object key for real snap photos attached to couple memories.
 * Null for preset snaps and every other memory kind.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('couple_memories', 'media_key', {
    type: DataTypes.STRING(300),
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('couple_memories', 'media_key');
};
