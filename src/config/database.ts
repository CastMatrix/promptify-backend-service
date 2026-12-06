import { Sequelize } from 'sequelize';
import type { Logger } from 'pino';
import type { AppConfig } from '@/config/env';

export function createSequelize(config: AppConfig, logger?: Logger): Sequelize {
  return new Sequelize(config.databaseUrl, {
    dialect: 'postgres',
    // Every connection runs SET TIME ZONE 'UTC'. Instants are stored in timestamptz.
    // PgBouncer transaction pooling clears that session setting between transactions.
    // The database default timezone is also UTC, so recycled server connections stay correct.
    timezone: 'UTC',
    logging:
      config.isDevelopment && logger
        ? (sql: string) => {
            logger.debug({ sql }, 'database query');
          }
        : false,
    benchmark: false,
    pool: {
      max: config.database.poolMax,
      min: config.database.poolMin,
      acquire: config.database.poolAcquireMs,
      idle: config.database.poolIdleMs,
    },
    dialectOptions: {
      connectionTimeoutMillis: config.database.connectionTimeoutMs,
      statement_timeout: config.database.statementTimeoutMs,
      ...(config.database.ssl ? { ssl: { rejectUnauthorized: true } } : {}),
    },
    define: {
      underscored: true,
      freezeTableName: true,
    },
  });
}
