import type { QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';
import { seedTriviaQuestions } from '@/database/seed-data/trivia-questions';

export const up: MigrationFn<QueryInterface> = async ({ context }) => {
  await seedTriviaQuestions(context);
};

export const down: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.bulkDelete('trivia_questions', {});
};
