import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Per-user language preference ('en' | 'ta' | 'hi'). Each partner's
 * setting is independent; push notifications are rendered in the
 * recipient's stored locale.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('users', 'locale', {
    type: DataTypes.STRING(10),
    allowNull: false,
    defaultValue: 'en',
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('users', 'locale');
};
