import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/** Timezone, birthdays, and dual-confirm reset for scratch-off. */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('scratch_sessions', 'timezone', {
    type: DataTypes.STRING(64),
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'creator_birthday', {
    type: DataTypes.STRING(5),
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'invited_birthday', {
    type: DataTypes.STRING(5),
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'reset_requested_by_user_id', {
    type: DataTypes.UUID,
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('scratch_sessions', 'reset_requested_by_user_id');
  await queryInterface.removeColumn('scratch_sessions', 'invited_birthday');
  await queryInterface.removeColumn('scratch_sessions', 'creator_birthday');
  await queryInterface.removeColumn('scratch_sessions', 'timezone');
};
