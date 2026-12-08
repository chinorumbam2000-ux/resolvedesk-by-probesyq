import pg from 'pg';
import { analysts as seedAnalysts } from '../../src/data/analysts';
import { seedTickets } from '../../src/data/tickets';
import type { Analyst, Ticket } from '../../src/types/ticket';
import { parseTicketRecord } from '../../src/utils/ticketSchema';
import { hashPassword, passwordPolicyError, type ScryptParams } from '../auth/passwords';
import { DEMO_ACCOUNTS, type DemoAccount } from '../../src/data/demoAccounts';
import { withTransaction, type Db, type DbClient } from './pool';
import { insertTickets } from './ticketRepository';

/**
 * Loads the synthetic dataset into the database. The seed files remain the
 * source of truth for the demonstration data: 24 synthetic tickets and 6
 * synthetic analysts (src/data), with their original ids, plus the synthetic
 * demo sign-in accounts (src/data/demoAccounts.ts). No real patients, employees,
 * hospitals or production systems are represented.
 */

export interface SeedData {
  analysts: readonly Analyst[];
  tickets: readonly Ticket[];
  accounts?: readonly DemoAccount[];
}

export const DEFAULT_SEED: SeedData = { analysts: seedAnalysts, tickets: seedTickets, accounts: DEMO_ACCOUNTS };

/** The demo accounts' password (from DEMO_USER_PASSWORD; never stored or logged) and hashing cost. */
export interface AccountCredentials {
  password: string;
  hashParams?: ScryptParams;
}

export interface SeedOptions {
  /** Without credentials no sign-in accounts are created. */
  credentials?: AccountCredentials | null;
}

export type SeedResult = { seeded: true; tickets: number; analysts: number; users: number } | { seeded: false; reason: string };

const TICKET_NUMBER = /^INC-(\d+)$/;

interface HashedAccount {
  account: DemoAccount;
  passwordHash: string;
}

async function hashAccounts(accounts: readonly DemoAccount[], credentials: AccountCredentials): Promise<HashedAccount[]> {
  const problem = passwordPolicyError(credentials.password);
  if (problem) throw new Error(`The demo account password is not acceptable: ${problem}`);
  const hashed: HashedAccount[] = [];
  // One hash per account, each with its own salt.
  for (const account of accounts) hashed.push({ account, passwordHash: await hashPassword(credentials.password, credentials.hashParams) });
  return hashed;
}

async function insertAccounts(client: DbClient, accounts: readonly HashedAccount[]) {
  for (const { account: a, passwordHash } of accounts) {
    await client.query(
      'INSERT INTO users (id, email, display_name, role, job_title, password_hash) VALUES ($1, $2, $3, $4, $5, $6)',
      [a.id, a.email.toLowerCase(), a.displayName, a.role, a.jobTitle, passwordHash],
    );
  }
}

/**
 * Inserts the seed data into empty tables:
 * - tickets and analysts, if there are no tickets or analysts yet;
 * - the sign-in accounts, if credentials are given and there are no accounts
 *   yet. On a database that already holds tickets (for example one created
 *   before sign-in existed), the accounts are added and linked to their analyst
 *   profiles and seeded tickets without changing any other ticket data.
 * Does nothing if both already exist.
 */
export async function seedDatabase(db: Db, data: SeedData = DEFAULT_SEED, { credentials = null }: SeedOptions = {}): Promise<SeedResult> {
  for (const ticket of data.tickets) {
    if (!parseTicketRecord(JSON.parse(JSON.stringify(ticket)), data.analysts)) {
      throw new Error(`Seed ticket ${ticket.id} failed validation; nothing was seeded.`);
    }
  }
  const accounts = data.accounts ?? [];
  for (const account of accounts) {
    if (account.role === 'analyst' && !data.analysts.some((a) => a.id === account.analystId)) {
      throw new Error(`Seed account ${account.id} names an unknown analyst profile; nothing was seeded.`);
    }
  }
  // Hashing is deliberately slow: do it before taking any locks.
  const hashed = credentials && accounts.length ? await hashAccounts(accounts, credentials) : [];

  return withTransaction(db, async (client) => {
    // Serialize concurrent seeders; the checks below then see any earlier seed.
    await client.query('LOCK TABLE users, analysts, tickets IN EXCLUSIVE MODE');
    const { rows } = await client.query<{ data: string; users: string }>(
      'SELECT (SELECT count(*) FROM tickets) + (SELECT count(*) FROM analysts) AS data, (SELECT count(*) FROM users) AS users',
    );
    const seedTicketData = Number(rows[0].data) === 0;
    const seedAccounts = hashed.length > 0 && Number(rows[0].users) === 0;
    if (!seedTicketData && !seedAccounts) return { seeded: false, reason: 'The database already contains data.' };

    if (seedAccounts) await insertAccounts(client, hashed);
    const linked = seedAccounts ? accounts : [];
    const accountFor = (analystId: string) => linked.find((a) => a.analystId === analystId)?.id ?? null;
    const requesterLinks = linked.flatMap((a) => (a.requesterOf ?? []).map((t) => ({ ...t, userId: a.id })));

    if (seedTicketData) {
      for (const a of data.analysts) {
        await client.query('INSERT INTO analysts (id, name, role, auth_subject) VALUES ($1, $2, $3, $4)', [a.id, a.name, a.role, accountFor(a.id)]);
      }
      const owners = new Map(
        requesterLinks.filter((l) => data.tickets.some((t) => t.id === l.ticketId && t.requester === l.requester)).map((l) => [l.ticketId, l.userId]),
      );
      await insertTickets(client, data.tickets, data.analysts, { requesterUserId: (t) => owners.get(t.id) ?? null });

      // Continue incident numbers after the highest seeded one (INC-1024 → INC-1025).
      const highest = Math.max(1000, ...data.tickets.map((t) => Number(TICKET_NUMBER.exec(t.id)?.[1] ?? 0)));
      if (highest >= 1001) await client.query(`SELECT setval('ticket_number_seq', $1, true)`, [highest]);
      else await client.query(`SELECT setval('ticket_number_seq', 1001, false)`);
    } else {
      // Existing ticket data: link the new accounts to their profiles and tickets.
      for (const a of linked) {
        if (a.analystId) await client.query('UPDATE analysts SET auth_subject = $2 WHERE id = $1 AND auth_subject IS NULL', [a.analystId, a.id]);
      }
      for (const link of requesterLinks) {
        // Only the ticket this requester submitted, while it can still change (closed tickets are read-only).
        await client.query(
          `UPDATE tickets SET requester_user_id = $2, version = version + 1
            WHERE id = $1 AND requester = $3 AND requester_user_id IS NULL AND status <> 'Closed'`,
          [link.ticketId, link.userId, link.requester],
        );
      }
    }

    return {
      seeded: true,
      tickets: seedTicketData ? data.tickets.length : 0,
      analysts: seedTicketData ? data.analysts.length : 0,
      users: seedAccounts ? hashed.length : 0,
    };
  });
}

/**
 * DEVELOPMENT ONLY. Deletes every ticket, analyst, history record, account
 * and session, and restores the synthetic seed data. Not reachable from the
 * application UI or the API; run through `npm run db:reset`, which refuses to
 * touch a production or non-local database (see assertResettable).
 */
export async function resetDatabase(db: Db, data: SeedData = DEFAULT_SEED, options: SeedOptions = {}): Promise<SeedResult> {
  await withTransaction(db, async (client) => {
    await client.query('TRUNCATE sessions, activity_events, escalations, investigation_notes, tickets, analysts, users');
    await client.query(`SELECT setval('ticket_number_seq', 1001, false)`);
  });
  return seedDatabase(db, data, options);
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Throws unless the database is local and the environment is not production. */
export function assertResettable(connectionString: string, env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'production') throw new Error('Refusing to reset: NODE_ENV is production.');
  const host = new URL(connectionString).hostname;
  if (!LOCAL_HOSTS.has(host) && env.ALLOW_DB_RESET !== 'true') {
    throw new Error(`Refusing to reset a database on ${host}: only local development databases can be reset.`);
  }
}

const DATABASE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

/**
 * Creates the database named in the connection string if it does not exist
 * (development and test setup). Connects to the server's `postgres` database
 * with the same credentials.
 */
export async function ensureDatabaseExists(connectionString: string): Promise<boolean> {
  const url = new URL(connectionString);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!DATABASE_NAME.test(name)) throw new Error('Database names may use lowercase letters, digits and underscores only.');
  url.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount) return false;
    // Identifiers cannot be parameters; the name was validated above.
    await admin.query(`CREATE DATABASE "${name}"`);
    return true;
  } finally {
    await admin.end();
  }
}
