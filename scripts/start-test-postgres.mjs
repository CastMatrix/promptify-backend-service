import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}

const url = new URL(connectionString);
const directory = path.resolve('.pgdata');
const database = url.pathname.replace(/^\//, '');
const postgres = new EmbeddedPostgres({
  databaseDir: directory,
  port: url.port ? Number(url.port) : 5432,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  persistent: true,
  authMethod: 'password',
  // Emoji in moods and reactions require a UTF-8 database. Windows initdb
  // otherwise follows the ANSI code page and rejects those characters.
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => undefined,
  onError: () => undefined,
});

if (!fs.existsSync(path.join(directory, 'PG_VERSION'))) {
  await postgres.initialise();
}
await postgres.start();

try {
  await postgres.createDatabase(database);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!/already exists/i.test(message)) {
    throw error;
  }
}

setInterval(() => undefined, 60_000);
