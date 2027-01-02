import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Telepathy becomes a shared round of choice questions. Old one-word
 * sessions return to the lobby so both phones start the new game together.
 */
export const up: MigrationFn<QueryInterface> = async ({
  context: queryInterface,
}) => {
  await queryInterface.addColumn('telepathy_prompts', 'options', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
  await queryInterface.addColumn('telepathy_prompts', 'surprise', {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });

  await queryInterface.addColumn('telepathy_sessions', 'mode', {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'daily',
  });
  await queryInterface.addColumn('telepathy_sessions', 'current_index', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('telepathy_sessions', 'questions', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
  await queryInterface.addColumn('telepathy_sessions', 'answers', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });
  await queryInterface.addColumn('telepathy_sessions', 'day_streak', {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('telepathy_sessions', 'last_played_on', {
    type: DataTypes.STRING(10),
    allowNull: true,
  });
  await queryInterface.addColumn('telepathy_sessions', 'history', {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: [],
  });

  await queryInterface.sequelize.query(`
    UPDATE telepathy_sessions
    SET phase = 'idle',
        current_index = 0,
        questions = '[]'::jsonb,
        answers = '[]'::jsonb
    WHERE phase <> 'idle'
  `);
};

export const down: MigrationFn<QueryInterface> = async ({
  context: queryInterface,
}) => {
  await queryInterface.removeColumn('telepathy_sessions', 'history');
  await queryInterface.removeColumn('telepathy_sessions', 'last_played_on');
  await queryInterface.removeColumn('telepathy_sessions', 'day_streak');
  await queryInterface.removeColumn('telepathy_sessions', 'answers');
  await queryInterface.removeColumn('telepathy_sessions', 'questions');
  await queryInterface.removeColumn('telepathy_sessions', 'current_index');
  await queryInterface.removeColumn('telepathy_sessions', 'mode');
  await queryInterface.removeColumn('telepathy_prompts', 'surprise');
  await queryInterface.removeColumn('telepathy_prompts', 'options');
};
