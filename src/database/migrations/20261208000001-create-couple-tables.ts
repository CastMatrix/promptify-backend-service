import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

const DAILY_PROMPTS = [
  'What is one tiny everyday habit of mine that secretly makes you smile?',
  'What song always makes you think of us?',
  'What meal do you want us to cook together next?',
  'What is a small thing I do that makes you feel loved?',
  'Where should we watch the sunset from?',
  'What is a nickname you have never told me you like?',
  'What part of today do you wish I had been there for?',
  'What is one place you want to show me in your city?',
  'What did you want to be when you were ten?',
  'What is a comfort show we should start together?',
  'What is something new you want to learn with me?',
  'What is your favorite photo of us, and why?',
  'What time of day do you miss me the most?',
  'What is a family story you want me to know?',
  'What snack should I bring the next time we meet?',
  'What is a fear that feels smaller when we talk?',
  'What outfit of mine is your favorite?',
  'What is one tradition you want us to invent?',
  'What does a perfect slow Sunday with me look like?',
  'What is a word in your language you want to teach me?',
  'What made you laugh the last time we talked?',
  'What is a dream you have not said out loud yet?',
  'What smell reminds you of home?',
  'What is the first thing you want to do when we are in the same room?',
  'What is a compliment you still remember me giving you?',
  'What song should be playing when we meet at the airport?',
  'What is one way I can support you this week?',
  'What is your favorite message I have ever sent?',
  'What season feels most like us?',
  'What is a tiny adventure we can plan before the next visit?',
  'What do you hope I never stop doing?',
  'What is one question you have always wanted to ask me?',
];

export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  const now = new Date();

  await queryInterface.createTable('homes', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    status: { type: DataTypes.STRING(20), allowNull: false },
    invite_code: { type: DataTypes.STRING(7), allowNull: false },
    creator_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    invited_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    linked_at: { type: DataTypes.DATE, allowNull: true },
    creator_last_seen_at: { type: DataTypes.DATE, allowNull: true },
    invited_last_seen_at: { type: DataTypes.DATE, allowNull: true },
    together: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    kilometers: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    creator_mood_emoji: { type: DataTypes.STRING(16), allowNull: true },
    creator_mood_label: { type: DataTypes.STRING(20), allowNull: true },
    creator_mood_note: { type: DataTypes.STRING(40), allowNull: true },
    invited_mood_emoji: { type: DataTypes.STRING(16), allowNull: true },
    invited_mood_label: { type: DataTypes.STRING(20), allowNull: true },
    invited_mood_note: { type: DataTypes.STRING(40), allowNull: true },
    meetup_title: { type: DataTypes.STRING(80), allowNull: true },
    meetup_at: { type: DataTypes.DATE, allowNull: true },
    question_streak: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });

  await queryInterface.sequelize.query(`
    ALTER TABLE homes
    ADD CONSTRAINT homes_status_check CHECK (status IN ('pending', 'linked', 'unlinked')),
    ADD CONSTRAINT homes_kilometers_check CHECK (kilometers >= 0 AND kilometers <= 20000)
  `);
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX homes_invite_code_open_uidx
    ON homes (invite_code)
    WHERE status <> 'unlinked'
  `);
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX homes_creator_active_uidx
    ON homes (creator_id)
    WHERE status IN ('pending', 'linked')
  `);
  await queryInterface.sequelize.query(`
    CREATE UNIQUE INDEX homes_invited_active_uidx
    ON homes (invited_id)
    WHERE status IN ('pending', 'linked') AND invited_id IS NOT NULL
  `);

  await queryInterface.createTable('daily_prompts', {
    id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
    body: { type: DataTypes.TEXT, allowNull: false },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.bulkInsert(
    'daily_prompts',
    DAILY_PROMPTS.map((body, index) => ({
      id: index + 1,
      body,
      sort_order: index + 1,
      created_at: now,
      updated_at: now,
    })),
  );

  await queryInterface.createTable('daily_questions', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    number: { type: DataTypes.INTEGER, allowNull: false },
    prompt_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'daily_prompts', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'RESTRICT',
    },
    prompt: { type: DataTypes.TEXT, allowNull: false },
    opened_at: { type: DataTypes.DATE, allowNull: false },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('daily_questions', ['home_id', 'number'], {
    name: 'daily_questions_home_number_uidx',
    unique: true,
  });

  await queryInterface.createTable('daily_answers', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    question_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'daily_questions', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    body: { type: DataTypes.TEXT, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('daily_answers', ['question_id', 'user_id'], {
    name: 'daily_answers_question_user_uidx',
    unique: true,
  });

  await queryInterface.createTable('couple_memories', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    author_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    kind: { type: DataTypes.STRING(20), allowNull: false },
    title: { type: DataTypes.STRING(200), allowNull: false },
    note: { type: DataTypes.STRING(500), allowNull: true },
    strokes: { type: DataTypes.JSONB, allowNull: true },
    snap_id: { type: DataTypes.STRING(20), allowNull: true },
    question_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'daily_questions', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    },
    reaction_emoji: { type: DataTypes.STRING(16), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.sequelize.query(`
    ALTER TABLE couple_memories
    ADD CONSTRAINT couple_memories_kind_check CHECK (kind IN ('doodle', 'snap', 'qa', 'mood')),
    ADD CONSTRAINT couple_memories_snap_check CHECK (
      snap_id IS NULL OR snap_id IN ('window', 'coffee', 'dusk')
    )
  `);
  await queryInterface.addIndex('couple_memories', ['home_id', 'created_at'], {
    name: 'couple_memories_home_created_idx',
  });
  await queryInterface.addIndex('couple_memories', ['home_id', 'kind', 'created_at'], {
    name: 'couple_memories_home_kind_created_idx',
  });

  await queryInterface.createTable('couple_milestones', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    label: { type: DataTypes.STRING(60), allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('couple_milestones', ['home_id', 'created_at'], {
    name: 'couple_milestones_home_created_idx',
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('couple_milestones');
  await queryInterface.dropTable('couple_memories');
  await queryInterface.dropTable('daily_answers');
  await queryInterface.dropTable('daily_questions');
  await queryInterface.dropTable('daily_prompts');
  await queryInterface.dropTable('homes');
};
