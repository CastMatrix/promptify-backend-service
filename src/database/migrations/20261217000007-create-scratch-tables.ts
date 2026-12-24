import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Scratch-off: a seeded surprise bank plus one live card per home. The
 * server deals a hidden surprise under a foil; both partners rub the foil
 * away with their fingers (each phone estimates its own scratched percent
 * and reports progress), and once half the foil is gone the card reveals
 * for both. The surprise text lives only on the session row server-side:
 * clients receive it solely in the revealed view. Session rows die with
 * the home; the bank is global.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('scratch_surprises', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    text: { type: DataTypes.STRING(240), allowNull: false },
    category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('scratch_surprises', ['category']);

  await queryInterface.createTable('scratch_sessions', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
    surprise_id: { type: DataTypes.UUID, allowNull: true },
    surprise_text: { type: DataTypes.STRING(240), allowNull: true },
    surprise_category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    foil_theme: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'gold' },
    scratch_percent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    dealt_by_user_id: { type: DataTypes.UUID, allowNull: true },
    revealed_by_user_id: { type: DataTypes.UUID, allowNull: true },
    rounds_played: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('scratch_sessions');
  await queryInterface.dropTable('scratch_surprises');
};
