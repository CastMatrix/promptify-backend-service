import type { QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';
import { seedTelepathyPrompts } from '@/database/seed-data/telepathy-prompts';

export const up: MigrationFn<QueryInterface> = async ({ context }) => {
  await seedTelepathyPrompts(context);
};

export const down: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.bulkDelete('telepathy_prompts', {});
};
