import type { QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';
import { seedRbac } from '@/database/seed-data/rbac';

export const up: MigrationFn<QueryInterface> = async ({ context }) => {
  await seedRbac(context);
};

export const down: MigrationFn<QueryInterface> = async ({ context }) => {
  await context.bulkDelete('role_permissions', {});
  await context.bulkDelete('user_roles', {});
  await context.bulkDelete('permissions', {});
  await context.bulkDelete('roles', {});
};
