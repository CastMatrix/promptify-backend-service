import type { QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';
import { seedScratchSurprises } from '@/database/seed-data/scratch-surprises';

export const up: MigrationFn<QueryInterface> = async ({ context }) => {
  await seedScratchSurprises(context);
};

export const down: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.bulkDelete('scratch_surprises', {});
};
