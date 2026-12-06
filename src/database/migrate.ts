import dotenv from 'dotenv';
import { loadEnv } from '@/config/env';
import { createCliSequelize, createSchemaMigrator } from '@/database/migrator';

async function main(): Promise<void> {
  dotenv.config(process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined);
  const config = loadEnv();
  const sequelize = createCliSequelize(config);
  const migrator = createSchemaMigrator(sequelize);
  try {
    if (process.argv.includes('--undo')) {
      await migrator.down();
    } else {
      await migrator.up();
    }
  } finally {
    await sequelize.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
