// Starts a real PostgreSQL 17 server from the embedded-postgres npm package.
// Used when Docker is not available. Data lives in .pgdata/ (git-ignored).
// Usage: node scripts/local-postgres.mjs   (keeps running until Ctrl+C)
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const port = Number(process.env.PG_PORT ?? 5544);
const databaseDir = resolve(process.cwd(), '.pgdata');
const fresh = !existsSync(resolve(databaseDir, 'PG_VERSION'));

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'komus',
  password: 'komus-dev-password',
  port,
  persistent: true,
  onLog: () => {},
  onError: (e) => console.error('[postgres]', e),
});

if (fresh) await pg.initialise();
await pg.start();
for (const db of ['komus', 'komus_test']) {
  try {
    await pg.createDatabase(db);
  } catch {
    // already exists
  }
}
console.log(`PostgreSQL ready on localhost:${port} (databases: komus, komus_test)`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
