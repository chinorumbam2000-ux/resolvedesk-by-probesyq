import { ConfigError, loadEnvFile, requireDatabaseUrl } from '../config';
import { migrate } from './migrate';
import { createPool } from './pool';
import { passwordPolicyError } from '../auth/passwords';
import { assertResettable, ensureDatabaseExists, resetDatabase, seedDatabase, type AccountCredentials } from './seed';

/**
 * Database commands for local development:
 *
 *   npm run db:setup     create the database if needed, migrate, seed if empty
 *   npm run db:migrate   apply pending migrations
 *   npm run db:seed      load the synthetic seed data into an empty database
 *                        (and the demo sign-in accounts, if there are none)
 *   npm run db:reset     DEVELOPMENT ONLY: erase everything and re-seed
 *
 * The target is DATABASE_URL (from the environment or .env). The demo
 * accounts' password comes from DEMO_USER_PASSWORD; it is hashed before it is
 * stored and is never printed.
 */

/** The demo account password from the environment, checked against the policy. */
function demoCredentials(env: NodeJS.ProcessEnv = process.env): AccountCredentials {
  const password = env.DEMO_USER_PASSWORD ?? '';
  if (!password || password.startsWith('replace-with')) {
    throw new ConfigError('DEMO_USER_PASSWORD is not set. Choose a password for the demo accounts in .env (see .env.example).');
  }
  const problem = passwordPolicyError(password);
  if (problem) throw new ConfigError(`DEMO_USER_PASSWORD: ${problem}`);
  return { password };
}

const USAGE = 'Usage: tsx server/db/cli.ts <setup|migrate|seed|reset>';

async function main(command: string | undefined): Promise<void> {
  if (!command || !['setup', 'migrate', 'seed', 'reset'].includes(command)) throw new ConfigError(USAGE);
  loadEnvFile();
  const url = requireDatabaseUrl();
  const target = describe(url);

  if (command === 'reset') assertResettable(url);
  const credentials = command === 'migrate' ? null : demoCredentials();
  if (command === 'setup' && (await ensureDatabaseExists(url))) console.log(`Created database ${target}.`);

  const db = createPool(url, { max: 2 });
  try {
    if (command === 'setup' || command === 'migrate') {
      const { applied, alreadyApplied } = await migrate(db, { log: (line) => console.log(line) });
      console.log(`Migrations: ${applied.length} applied, ${alreadyApplied.length} already up to date (${target}).`);
    }
    if (command === 'setup' || command === 'seed') {
      const result = await seedDatabase(db, undefined, { credentials });
      console.log(result.seeded ? `Seeded ${summary(result)} (${target}).` : `Seed skipped: ${result.reason}`);
    }
    if (command === 'reset') {
      const result = await resetDatabase(db, undefined, { credentials });
      if (result.seeded) console.log(`Reset ${target}: restored ${summary(result)}.`);
    }
  } finally {
    await db.end();
  }
}

const summary = (r: { tickets: number; analysts: number; users: number }) =>
  `${r.tickets} synthetic tickets, ${r.analysts} analysts and ${r.users} demo sign-in accounts`;

/** host:port/database, never the credentials. */
function describe(connectionString: string): string {
  const url = new URL(connectionString);
  return `${url.hostname}:${url.port || 5432}${url.pathname}`;
}

main(process.argv[2]).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ResolveDesk database: ${message || (error as { code?: string }).code || 'failed'}`);
  process.exitCode = 1;
});
