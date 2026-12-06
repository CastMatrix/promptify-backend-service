import type { QueryInterface } from 'sequelize';
import { QueryTypes } from 'sequelize';
import type { MigrationFn } from 'umzug';

interface TimestampColumn {
  table_name: string;
  column_name: string;
}

/**
 * Store every instant as timestamptz and make UTC the database default.
 * Existing timestamp-without-time-zone values are read as UTC, which matches
 * how this application writes JavaScript Date values.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      EXECUTE format('ALTER DATABASE %I SET timezone TO ''UTC''', current_database());
    END $$;
  `);

  const columns = await queryInterface.sequelize.query<TimestampColumn>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND data_type = 'timestamp without time zone'`,
    { type: QueryTypes.SELECT },
  );

  for (const column of columns) {
    await queryInterface.sequelize.query(
      `ALTER TABLE ${quoteIdent(column.table_name)}
       ALTER COLUMN ${quoteIdent(column.column_name)}
       TYPE timestamptz
       USING ${quoteIdent(column.column_name)} AT TIME ZONE 'UTC'`,
    );
  }
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(`
    DO $$
    BEGIN
      EXECUTE format('ALTER DATABASE %I RESET timezone', current_database());
    END $$;
  `);
};

function quoteIdent(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}
