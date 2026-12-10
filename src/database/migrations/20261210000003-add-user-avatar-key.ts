import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Profile photo storage key. The object itself lives in object storage
 * (local disk in development, S3 in production); only the key is kept here.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('users', 'avatar_key', {
    type: DataTypes.STRING(300),
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('users', 'avatar_key');
};
