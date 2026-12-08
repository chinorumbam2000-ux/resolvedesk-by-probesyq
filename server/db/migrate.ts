import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './pool';

/**
 * Forward-only schema migrations.
 *
 * Migrations are numbered SQL files in server/db/migrations
 * (`0001_initial_schema.sql`, `0002_...`). Each one runs once, inside its own
 * transaction, and is recorded in `schema_migrations` with a checksum. A
 * migration that has already been applied must never be edited: the runner
 * refuses to continue if an applied file's checksum changes. A
 * session-level advisory lock stops two processes migrating at once.
 */

export const MIGRATIONS_DIR = fileURLToPath(new URL('./migrations/', import.meta.url));

const MIGRATION_FILE = /^(\d{4})_[a-z0-9_]+\.sql$/;
/** Arbitrary constant identifying ResolveDesk's migration lock. */
const MIGRATION_LOCK_KEY = 4_870_118;

export interface Migration {
  id: string;
  sql: string;
  checksum: string;
}

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationError';
  }
}

export async function loadMigrations(dir = MIGRATIONS_DIR): Promise<Migration[]> {
  const files = (await readdir(dir)).filter((name) => MIGRATION_FILE.test(name)).sort();
  const numbers = files.map((name) => name.slice(0, 4));
  const duplicate = numbers.find((n, i) => numbers.indexOf(n) !== i);
  if (duplicate) throw new MigrationError(`Two migrations share the number ${duplicate}.`);
  return Promise.all(
    files.map(async (name) => {
      const sql = await readFile(join(dir, name), 'utf8');
      return { id: name.replace(/\.sql$/, ''), sql, checksum: createHash('sha256').update(sql).digest('hex') };
    }),
  );
}

export interface MigrationReport {
  applied: string[];
  alreadyApplied: string[];
}

export async function migrate(db: Db, options: { dir?: string; log?: (line: string) => void } = {}): Promise<MigrationReport> {
  const log = options.log ?? (() => {});
  const migrations = await loadMigrations(options.dir);
  const client = await db.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id         text PRIMARY KEY,
        checksum   text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ id: string; checksum: string }>('SELECT id, checksum FROM schema_migrations');
    const recorded = new Map(rows.map((r) => [r.id, r.checksum]));

    const known = new Set(migrations.map((m) => m.id));
    const unknown = [...recorded.keys()].filter((id) => !known.has(id));
    if (unknown.length) {
      throw new MigrationError(`The database has migrations this code does not know about: ${unknown.join(', ')}.`);
    }

    const report: MigrationReport = { applied: [], alreadyApplied: [] };
    for (const migration of migrations) {
      const checksum = recorded.get(migration.id);
      if (checksum !== undefined) {
        if (checksum !== migration.checksum) {
          throw new MigrationError(
            `Migration ${migration.id} was changed after it was applied. Add a new migration instead of editing an applied one.`,
          );
        }
        report.alreadyApplied.push(migration.id);
        continue;
      }
      try {
        await client.query('BEGIN');
        await client.query(migration.sql);
        await client.query('INSERT INTO schema_migrations (id, checksum) VALUES ($1, $2)', [migration.id, migration.checksum]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw new MigrationError(`Migration ${migration.id} failed and was rolled back: ${(error as Error).message}`);
      }
      report.applied.push(migration.id);
      log(`Applied ${migration.id}`);
    }
    return report;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => {});
    client.release();
  }
}
