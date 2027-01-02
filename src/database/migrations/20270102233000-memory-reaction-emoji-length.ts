import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/** Keypad reactions can be longer than the original five preset emoji. */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.changeColumn('couple_memories', 'reaction_emoji', {
    type: DataTypes.STRING(32),
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.changeColumn('couple_memories', 'reaction_emoji', {
    type: DataTypes.STRING(16),
    allowNull: true,
  });
};
