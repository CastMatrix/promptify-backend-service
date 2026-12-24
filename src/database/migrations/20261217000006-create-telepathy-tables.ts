import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Telepathy: a seeded prompt bank plus one live session per home. Both
 * partners secretly type a one-word answer to the same prompt; when both
 * are in, the answers reveal and a match grows the couple's streak. The
 * current prompt is snapshotted on the session so both phones always see
 * the same words. Session rows die with the home; the bank is global.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('telepathy_prompts', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    text: { type: DataTypes.STRING(200), allowNull: false },
    category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('telepathy_prompts', ['category']);

  await queryInterface.createTable('telepathy_sessions', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
    prompt_id: { type: DataTypes.UUID, allowNull: true },
    prompt_text: { type: DataTypes.STRING(200), allowNull: true },
    prompt_category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    entry_a: { type: DataTypes.STRING(120), allowNull: true },
    entry_b: { type: DataTypes.STRING(120), allowNull: true },
    a_next: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    b_next: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    rounds_played: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    matches: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    current_streak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    best_streak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('telepathy_sessions');
  await queryInterface.dropTable('telepathy_prompts');
};
