import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Couple trivia grows modes, streaks, history, and questions that are about
 * the two of them. Custom questions belong to one home and disappear with it.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('trivia_questions', 'kind', {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'predict',
  });
  await queryInterface.addColumn('trivia_questions', 'guess_prompt', {
    type: DataTypes.STRING(300),
    allowNull: false,
    defaultValue: '',
  });
  await queryInterface.addColumn('trivia_questions', 'reveal_note', {
    type: DataTypes.STRING(240),
    allowNull: false,
    defaultValue: '',
  });

  await queryInterface.addColumn('trivia_sessions', 'mode', {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'daily',
  });
  await queryInterface.addColumn('trivia_sessions', 'category', {
    type: DataTypes.STRING(48),
    allowNull: false,
    defaultValue: '',
  });
  await queryInterface.addColumn('trivia_sessions', 'streak', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('trivia_sessions', 'last_daily_on', {
    type: DataTypes.STRING(10),
    allowNull: true,
  });
  await queryInterface.addColumn('trivia_sessions', 'history', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });

  await queryInterface.createTable('trivia_custom_questions', {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
    },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    prompt: { type: DataTypes.STRING(300), allowNull: false },
    guess_prompt: { type: DataTypes.STRING(300), allowNull: false },
    options: { type: DataTypes.JSONB, allowNull: false },
    category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: 'aboutMe' },
    reveal_note: { type: DataTypes.STRING(240), allowNull: false, defaultValue: '' },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('trivia_custom_questions', ['home_id']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('trivia_custom_questions');
  await queryInterface.removeColumn('trivia_sessions', 'history');
  await queryInterface.removeColumn('trivia_sessions', 'last_daily_on');
  await queryInterface.removeColumn('trivia_sessions', 'streak');
  await queryInterface.removeColumn('trivia_sessions', 'category');
  await queryInterface.removeColumn('trivia_sessions', 'mode');
  await queryInterface.removeColumn('trivia_questions', 'reveal_note');
  await queryInterface.removeColumn('trivia_questions', 'guess_prompt');
  await queryInterface.removeColumn('trivia_questions', 'kind');
};
