import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Couple trivia: a shared question bank plus one live session per home.
 * Questions carry four options and the correct index; sessions snapshot the
 * dealt round (shuffled options, answers, next-flags) server-side so the
 * correct answer is never sent to a phone before both partners answered.
 * Session rows die with the home; the bank is global.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('trivia_questions', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    prompt: { type: DataTypes.STRING(300), allowNull: false },
    options: { type: DataTypes.JSONB, allowNull: false },
    correct_index: { type: DataTypes.INTEGER, allowNull: false },
    category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('trivia_questions', ['category']);

  await queryInterface.createTable('trivia_sessions', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
    current_index: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    questions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    rounds_played: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    a_total_score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    b_total_score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('trivia_sessions');
  await queryInterface.dropTable('trivia_questions');
};
