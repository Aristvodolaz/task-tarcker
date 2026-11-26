import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

// Applies committed migrations to the TEST database before any suite runs.
// The URL is forced here: vitest's `env` option only reaches workers, not this process,
// and a developer's .env must never be migrated by the test run by accident.
const TEST_DATABASE_URL =
  'postgresql://komus:komus-dev-password@localhost:5544/komus_test?schema=public';

export default function setup(): void {
  const prismaCli = join(process.cwd(), 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'inherit',
  });
}
