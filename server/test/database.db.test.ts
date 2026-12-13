import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { USER_ROLES } from '../../src/auth/permissions';
import { analysts } from '../../src/data/analysts';
import { seedTickets } from '../../src/data/tickets';
import {
  ACTIVITY_EVENT_TYPES,
  ANALYST_ROLES,
  APPLICATIONS,
  DEPARTMENTS,
  ESCALATION_DESTINATIONS,
  IMPACT_SCOPES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from '../../src/types/ticket';
import { MIGRATIONS_DIR, MigrationError, loadMigrations, migrate } from '../db/migrate';
import pg from 'pg';
import { DEFAULT_SEED, assertResettable, resetDatabase, seedDatabase } from '../db/seed';
import { findTicket, listAnalysts, listTickets, nextTicketNumber } from '../db/ticketRepository';
import { TEST_CREDENTIALS, db, resetTestDatabase } from './harness';
import { testDatabaseUrl } from './testDatabase';

beforeEach(resetTestDatabase);

/** Copies the real migrations into a scratch directory. */
async function copyMigrations(dir: string) {
  for (const m of await loadMigrations()) await copyFile(join(MIGRATIONS_DIR, `${m.id}.sql`), join(dir, `${m.id}.sql`));
}

/** Expects a statement to fail with a restrict_violation from the history/ticket guards. */
async function expectRefused(sql: string, params: unknown[] = []) {
  await expect(db.query(sql, params)).rejects.toMatchObject({ code: '23001' });
}

describe('migrations', () => {
  it('are numbered, recorded with a checksum, and re-running applies nothing', async () => {
    const files = await loadMigrations();
    expect(files[0].id).toBe('0001_initial_schema');
    const { rows } = await db.query<{ id: string; checksum: string }>('SELECT id, checksum FROM schema_migrations ORDER BY id');
    expect(rows).toEqual(files.map((m) => ({ id: m.id, checksum: m.checksum })));
    expect(await migrate(db)).toEqual({ applied: [], alreadyApplied: files.map((m) => m.id) });
  });

  it('refuse to continue if an applied migration was edited', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'resolvedesk-migrations-'));
    try {
      await copyMigrations(dir);
      await writeFile(join(dir, '0001_initial_schema.sql'), '-- edited after it was applied\nSELECT 1;');
      await expect(migrate(db, { dir })).rejects.toThrow(/was changed after it was applied/);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('roll back a failing migration completely', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'resolvedesk-migrations-'));
    try {
      await copyMigrations(dir);
      await writeFile(join(dir, '9999_broken.sql'), 'CREATE TABLE should_not_exist (id int);\nSELECT * FROM missing_table;');
      await expect(migrate(db, { dir })).rejects.toBeInstanceOf(MigrationError);
      const { rows } = await db.query(`SELECT to_regclass('should_not_exist') AS t, (SELECT count(*) FROM schema_migrations WHERE id = '9999_broken') AS n`);
      expect(rows[0]).toEqual({ t: null, n: '0' });
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});

describe('upgrading a database created before sign-in existed (migration 0002)', () => {
  it('keeps every existing ticket, history record and analyst unchanged', async () => {
    // A separate schema holds a database at the pre-authentication schema (0001 only).
    const schema = 'upgrade_check';
    await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE; CREATE SCHEMA ${schema}`);
    const scratch = new pg.Pool({ connectionString: testDatabaseUrl(), options: `-c search_path=${schema}`, max: 2 });
    const dir = await mkdtemp(join(tmpdir(), 'resolvedesk-migrations-'));
    try {
      await copyFile(join(MIGRATIONS_DIR, '0001_initial_schema.sql'), join(dir, '0001_initial_schema.sql'));
      expect((await migrate(scratch, { dir })).applied).toEqual(['0001_initial_schema']);
      await scratch.query(`
        INSERT INTO analysts (id, name, role) VALUES ('AN-105', 'Tadiwa Chimukoko', 'Senior Application Analyst');
        INSERT INTO tickets (id, title, description, requester, requester_role, department, application, module, category,
                             priority, status, impact_scope, patient_care_impact, impact_description, workaround,
                             assigned_analyst_id, created_at, updated_at)
        VALUES ('INC-1001', 'Synthetic title', 'Synthetic description', 'Rumbidzai Chirenje', 'ED Charge Nurse', 'Emergency Department',
                'EHR', NULL, 'EHR Application', 'High', 'Open', 'Single User', false, 'Synthetic impact', NULL, 'AN-105',
                '2026-12-01T10:00:00Z', '2026-12-01T10:05:00Z');
        INSERT INTO activity_events (id, ticket_id, position, occurred_at, type, actor, actor_analyst_id, message, change_from, change_to)
        VALUES ('INC-1001-E01', 'INC-1001', 1, '2026-12-01T10:00:00Z', 'created', 'Rumbidzai Chirenje', NULL, 'Ticket submitted', NULL, 'New'),
               ('INC-1001-E02', 'INC-1001', 2, '2026-12-01T10:05:00Z', 'assigned', 'Tadiwa Chimukoko', 'AN-105', 'Assigned', NULL, 'Tadiwa Chimukoko');
        INSERT INTO investigation_notes (id, ticket_id, position, created_at, author, author_analyst_id, title, detail)
        VALUES ('INC-1001-N01', 'INC-1001', 1, '2026-12-01T10:05:00Z', 'Tadiwa Chimukoko', 'AN-105', 'Note', 'Synthetic note');`);
      const snapshot = () =>
        scratch.query(`SELECT (SELECT json_agg(t) FROM (SELECT id, title, status, version, updated_at FROM tickets) t) AS tickets,
                              (SELECT json_agg(e ORDER BY e.id) FROM (SELECT id, actor, message FROM activity_events) e) AS events,
                              (SELECT json_agg(n) FROM (SELECT id, author, detail FROM investigation_notes) n) AS notes,
                              (SELECT json_agg(a) FROM (SELECT id, name, role FROM analysts) a) AS analysts`);
      const before = (await snapshot()).rows[0];

      expect((await migrate(scratch)).applied).toEqual(['0002_authentication']);
      expect((await snapshot()).rows[0]).toEqual(before);
      const { rows } = await scratch.query(
        `SELECT (SELECT requester_user_id FROM tickets) AS owner, (SELECT count(*) FROM activity_events WHERE recorded_by_user_id IS NOT NULL) AS recorded`,
      );
      expect(rows[0]).toEqual({ owner: null, recorded: '0' });
    } finally {
      await scratch.end();
      await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await rm(dir, { recursive: true });
    }
  });

  it('adds the demo accounts to existing ticket data, linking profiles and tickets without other changes', async () => {
    await resetDatabase(db, DEFAULT_SEED, { credentials: null });
    expect(Number((await db.query('SELECT count(*) AS n FROM users')).rows[0].n)).toBe(0);
    const fingerprintBefore = await db.query(`SELECT id, version FROM tickets WHERE id <> 'INC-1021' ORDER BY id`);

    expect(await seedDatabase(db, DEFAULT_SEED, { credentials: TEST_CREDENTIALS })).toEqual({ seeded: true, tickets: 0, analysts: 0, users: 9 });
    const links = await db.query(`SELECT id, auth_subject FROM analysts ORDER BY id`);
    expect(links.rows.map((r) => r.auth_subject)).toEqual(['USR-101', 'USR-102', 'USR-103', 'USR-104', 'USR-105', 'USR-106']);
    const owned = await db.query(`SELECT id, requester_user_id, version FROM tickets WHERE requester_user_id IS NOT NULL`);
    expect(owned.rows).toEqual([{ id: 'INC-1021', requester_user_id: 'USR-302', version: 2 }]);
    expect((await db.query(`SELECT id, version FROM tickets WHERE id <> 'INC-1021' ORDER BY id`)).rows).toEqual(fingerprintBefore.rows);

    // Running it again changes nothing.
    expect(await seedDatabase(db, DEFAULT_SEED, { credentials: TEST_CREDENTIALS })).toEqual({ seeded: false, reason: 'The database already contains data.' });
  });

  it('never lets a ticket change its requester account once linked', async () => {
    await expectRefused(`UPDATE tickets SET requester_user_id = 'USR-301', version = version + 1 WHERE id = 'INC-1021'`);
    await expectRefused(`UPDATE tickets SET requester_user_id = NULL, version = version + 1 WHERE id = 'INC-1021'`);
  });

  it('stores only hashed passwords and hashed session tokens (constraints)', async () => {
    await expect(
      db.query(`INSERT INTO users (id, email, display_name, role, job_title, password_hash) VALUES ('USR-999', 'x@resolvedesk.example', 'X Y', 'requester', 'Nurse', 'plaintext-password')`),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.query(`INSERT INTO users (id, email, display_name, role, job_title, password_hash) SELECT 'USR-998', 'Upper@resolvedesk.example', 'X Y', 'requester', 'Nurse', password_hash FROM users LIMIT 1`),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.query(`INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, absolute_expires_at) VALUES ('\\x00', 'USR-105', now(), now(), now(), now())`),
    ).rejects.toMatchObject({ code: '23514' });
  });
});

describe('schema vocabularies', () => {
  it.each([
    ['ticket_status', TICKET_STATUSES],
    ['ticket_priority', TICKET_PRIORITIES],
    ['ticket_category', TICKET_CATEGORIES],
    ['application_name', APPLICATIONS],
    ['department_name', DEPARTMENTS],
    ['impact_scope', IMPACT_SCOPES],
    ['analyst_role', ANALYST_ROLES],
    ['escalation_destination', ESCALATION_DESTINATIONS],
    ['activity_event_type', ACTIVITY_EVENT_TYPES],
    ['user_role', USER_ROLES],
  ])('%s accepts exactly the values the application uses', async (domain, values) => {
    for (const value of values) await expect(db.query(`SELECT $1::${domain}`, [value])).resolves.toBeDefined();
    await expect(db.query(`SELECT $1::${domain}`, ['Not a real value'])).rejects.toMatchObject({ code: '23514' });
  });
});

describe('seed data', () => {
  it('loads every synthetic ticket and analyst unchanged (timestamps normalized to UTC)', async () => {
    const utc = (value: unknown): unknown =>
      typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)
        ? new Date(value).toISOString()
        : Array.isArray(value)
          ? value.map(utc)
          : value && typeof value === 'object'
            ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, utc(v)]))
            : value;
    expect(await listAnalysts(db)).toEqual(analysts);
    const stored = await listTickets(db, analysts);
    expect(stored.map((s) => s.ticket)).toEqual(seedTickets.map(utc));
    expect(stored.every((s) => s.version === 1)).toBe(true);
  });

  it('continues incident numbers after the highest seeded ticket', async () => {
    expect(await nextTicketNumber(db)).toBe('INC-1025');
  });

  it('is skipped when the database already has data', async () => {
    expect(await seedDatabase(db)).toEqual({ seeded: false, reason: 'The database already contains data.' });
    expect(await seedDatabase(db, DEFAULT_SEED, { credentials: TEST_CREDENTIALS })).toEqual({ seeded: false, reason: 'The database already contains data.' });
    expect((await listTickets(db, analysts)).length).toBe(24);
  });

  it('links recorded actors to analysts where the actor is a team member', async () => {
    const { rows } = await db.query<{ actor: string; actor_analyst_id: string | null }>(
      `SELECT DISTINCT actor, actor_analyst_id FROM activity_events ORDER BY actor`,
    );
    for (const row of rows) expect(row.actor_analyst_id).toBe(analysts.find((a) => a.name === row.actor)?.id ?? null);
    expect(rows.some((r) => r.actor_analyst_id === null)).toBe(true); // requesters and "System"
  });
});

describe('history is append-only in the database itself', () => {
  it.each(['activity_events', 'investigation_notes', 'escalations'])('%s rows cannot be updated or deleted', async (table) => {
    await expectRefused(`UPDATE ${table} SET id = id WHERE ticket_id = 'INC-1008'`);
    await expectRefused(`DELETE FROM ${table} WHERE ticket_id = 'INC-1008'`);
  });

  it('tickets cannot be deleted, and their intake details cannot change', async () => {
    await expectRefused(`DELETE FROM tickets WHERE id = 'INC-1013'`);
    await expectRefused(`UPDATE tickets SET title = 'Rewritten', version = version + 1 WHERE id = 'INC-1013'`);
    await expectRefused(`UPDATE tickets SET created_at = now(), version = version + 1 WHERE id = 'INC-1013'`);
  });

  it('a documented resolution cannot be rewritten and a closed ticket cannot change', async () => {
    await expectRefused(`UPDATE tickets SET root_cause = 'Different cause', version = version + 1 WHERE id = 'INC-1012'`);
    await expectRefused(`UPDATE tickets SET priority = 'Low', version = version + 1 WHERE id = 'INC-1001'`);
  });

  it('every update advances the version by exactly one', async () => {
    await expectRefused(`UPDATE tickets SET priority = 'Low' WHERE id = 'INC-1013'`);
    await expectRefused(`UPDATE tickets SET priority = 'Low', version = version + 2 WHERE id = 'INC-1013'`);
    await expect(db.query(`UPDATE tickets SET priority = 'Low', version = version + 1 WHERE id = 'INC-1013'`)).resolves.toMatchObject({ rowCount: 1 });
  });

  it('constraints refuse inconsistent states', async () => {
    // A resolved ticket must have its documentation; a non-New ticket must be assigned.
    await expect(
      db.query(`UPDATE tickets SET status = 'Resolved', version = version + 1 WHERE id = 'INC-1013'`),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      db.query(`UPDATE tickets SET assigned_analyst_id = NULL, version = version + 1 WHERE id = 'INC-1013'`),
    ).rejects.toMatchObject({ code: '23514' });
  });
});

describe('stored data is validated on every read', () => {
  it('a ticket whose state contradicts its history is refused', async () => {
    await db.query(`UPDATE tickets SET status = 'Pending', version = version + 1 WHERE id = 'INC-1013'`); // no history event
    await expect(findTicket(db, 'INC-1013', analysts)).rejects.toThrow('Stored ticket INC-1013 failed validation.');
    const skipped: string[] = [];
    const stored = await listTickets(db, analysts, { onInvalid: (id) => skipped.push(id) });
    expect(skipped).toEqual(['INC-1013']);
    expect(stored).toHaveLength(23);
  });
});

describe('safety guards', () => {
  it('db:reset refuses production and non-local databases', () => {
    expect(() => assertResettable('postgres://u:p@127.0.0.1:5433/resolvedesk', { NODE_ENV: 'production' })).toThrow(/production/);
    expect(() => assertResettable('postgres://u:p@db.example.org:5432/resolvedesk', {})).toThrow(/only local development databases/);
    expect(() => assertResettable('postgres://u:p@localhost:5433/resolvedesk', {})).not.toThrow();
  });

  it('integration tests refuse a database whose name does not end in _test', () => {
    const saved = process.env.TEST_DATABASE_URL;
    try {
      process.env.TEST_DATABASE_URL = 'postgres://u:p@127.0.0.1:5433/resolvedesk';
      expect(() => testDatabaseUrl()).toThrow(/must end in _test/);
    } finally {
      process.env.TEST_DATABASE_URL = saved;
    }
    expect(testDatabaseUrl()).toMatch(/_test$/);
  });
});
