import dotenv from 'dotenv';
import { loadEnv } from '@/config/env';
import { createCliSequelize, createSeedMigrator } from '@/database/migrator';
import { seedAdminUser } from '@/database/seed-data/admin-user';

async function main(): Promise<void> {
  dotenv.config(process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined);
  const config = loadEnv();
  const sequelize = createCliSequelize(config);
  const seeder = createSeedMigrator(sequelize);
  try {
    if (process.argv.includes('--undo')) {
      await seeder.down();
      return;
    }
    await seeder.up();
    await seedAdminUser(sequelize, config);
  } finally {
    await sequelize.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
