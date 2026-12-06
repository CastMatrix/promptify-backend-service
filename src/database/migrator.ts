import path from 'node:path';
import type { QueryInterface, Sequelize } from 'sequelize';
import { Umzug, SequelizeStorage } from 'umzug';
import type { AppConfig } from '@/config/env';
import { createSequelize } from '@/config/database';

const umzugLogger = {
  info: (message: Record<string, unknown>) => console.info(message),
  warn: (message: Record<string, unknown>) => console.warn(message),
  error: (message: Record<string, unknown>) => console.error(message),
  debug: (message: Record<string, unknown>) => console.debug(message),
};

function migrationGlob(folderName: string): string {
  const extension = __filename.endsWith('.ts') ? 'ts' : 'js';
  return path.join(__dirname, folderName, `*.${extension}`).replace(/\\/g, '/');
}

export function createQueryMigrator(
  sequelize: Sequelize,
  folderName: string,
  modelName: string,
): Umzug<QueryInterface> {
  return new Umzug<QueryInterface>({
    migrations: { glob: migrationGlob(folderName) },
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize, modelName }),
    logger: umzugLogger,
  });
}

export function createSchemaMigrator(sequelize: Sequelize): Umzug<QueryInterface> {
  return createQueryMigrator(sequelize, 'migrations', 'SequelizeMeta');
}

export function createSeedMigrator(sequelize: Sequelize): Umzug<QueryInterface> {
  return createQueryMigrator(sequelize, 'seeders', 'SequelizeData');
}

export function createCliSequelize(config: AppConfig): Sequelize {
  return createSequelize(config);
}
