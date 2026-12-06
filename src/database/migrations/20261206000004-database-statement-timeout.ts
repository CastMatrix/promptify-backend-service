import type { QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * PgBouncer transaction pooling runs DISCARD ALL between transactions, which
 * clears a statement_timeout set only on the client session. The database
 * default survives that reset. 15s matches DATABASE_STATEMENT_TIMEOUT_MS.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      EXECUTE format(
        'ALTER DATABASE %I SET statement_timeout TO ''15s''',
        current_database()
      );
    END $$;
  `);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      EXECUTE format('ALTER DATABASE %I RESET statement_timeout', current_database());
    END $$;
  `);
};
