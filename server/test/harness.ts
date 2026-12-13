import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll } from 'vitest';
import type { AuthUser } from '../../src/auth/permissions';
import { createTicketService, type TicketService } from '../../src/services/ticketService';
import { buildApp } from '../app';
import { createAuthService } from '../auth/authService';
import type { ScryptParams } from '../auth/passwords';
import { createSignInLimiter, type SignInLimiter } from '../auth/rateLimit';
import { DEMO_EMAIL_DOMAIN } from '../../src/data/demoAccounts';
import { createPool, type Db, type Queryable } from '../db/pool';
import { DEFAULT_SEED, resetDatabase } from '../db/seed';
import { createTicketCommands } from '../ticketCommands';
import type { Ticket } from '../../src/types/ticket';
import { testDatabaseUrl } from './testDatabase';

/**
 * Integration-test harness: the real API (Fastify), the real database (the
 * isolated _test database) and the real browser ticket service, connected by
 * an in-process `fetch` (with its own cookie jar, like a browser) so no port
 * is opened.
 */

export const NOW = new Date('2026-12-05T16:42:00Z');

/** Synthetic test-only password for the seeded demo accounts. */
export const TEST_PASSWORD = 'synthetic-test-password-9';
/** Cheap hashing for tests only (the application default is far stronger). */
export const TEST_HASH_PARAMS: ScryptParams = { N: 1024, r: 8, p: 1 };

const email = (login: string) => `${login}@${DEMO_EMAIL_DOMAIN}`;
export const ACCOUNTS = {
  tadiwa: email('tadiwa.chimukoko'),
  rutendo: email('rutendo.moyo'),
  admin: email('admin'),
  tatenda: email('tatenda.mhlanga'),
  susan: email('susan.garande'),
} as const;
export type AccountName = keyof typeof ACCOUNTS;

/** The seeded accounts as the API reports them (for calling commands directly). */
export const USERS: Record<AccountName, AuthUser> = {
  tadiwa: { id: 'USR-105', email: ACCOUNTS.tadiwa, displayName: 'Tadiwa Chimukoko', role: 'analyst', jobTitle: 'Senior Application Analyst', analystId: 'AN-105' },
  rutendo: { id: 'USR-101', email: ACCOUNTS.rutendo, displayName: 'Rutendo Moyo', role: 'analyst', jobTitle: 'LIS Analyst', analystId: 'AN-101' },
  admin: { id: 'USR-201', email: ACCOUNTS.admin, displayName: 'Nyasha Sibanda', role: 'admin', jobTitle: 'Support Administrator', analystId: null },
  tatenda: { id: 'USR-301', email: ACCOUNTS.tatenda, displayName: 'Tatenda Mhlanga', role: 'requester', jobTitle: 'Laboratory Technologist', analystId: null },
  susan: {
    id: 'USR-302',
    email: ACCOUNTS.susan,
    displayName: 'Susan Garande',
    role: 'requester',
    jobTitle: 'Laboratory Client Services Representative',
    analystId: null,
  },
};

export const db: Db = createPool(testDatabaseUrl(), { max: 12 });
afterAll(() => db.end());

export const TEST_CREDENTIALS = { password: TEST_PASSWORD, hashParams: TEST_HASH_PARAMS };

/** Erases the test database and restores the synthetic seed data and demo accounts. */
export async function resetTestDatabase(): Promise<void> {
  await resetDatabase(db, DEFAULT_SEED, { credentials: TEST_CREDENTIALS });
}

export type CookieJar = Map<string, string>;

/** Applies Set-Cookie headers to the jar (a minimal browser cookie store). */
function storeCookies(jar: CookieJar, setCookie: string | string[] | undefined) {
  for (const header of [setCookie ?? []].flat()) {
    const [pair, ...attributes] = header.split(';');
    const separator = pair.indexOf('=');
    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    if (!value || attributes.some((a) => /^\s*max-age=0\s*$/i.test(a))) jar.delete(name);
    else jar.set(name, value);
  }
}

const cookieHeader = (jar: CookieJar) => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');

/** A `fetch` that sends requests to the Fastify app in-process, keeping cookies in `jar`. */
export function injectFetch(app: FastifyInstance, jar: CookieJar = new Map()): typeof fetch {
  return async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://resolvedesk.test');
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    if (jar.size) headers.cookie = cookieHeader(jar);
    const response = await app.inject({
      method: (init?.method ?? 'GET') as 'GET' | 'POST' | 'DELETE',
      url: url.pathname + url.search,
      headers,
      payload: typeof init?.body === 'string' ? init.body : undefined,
    });
    storeCookies(jar, response.headers['set-cookie']);
    const responseHeaders = new Headers();
    for (const [key, value] of Object.entries(response.headers)) {
      if (value !== undefined) responseHeaders.set(key, Array.isArray(value) ? value.join(', ') : String(value));
    }
    return new Response(response.statusCode === 204 ? null : response.body, { status: response.statusCode, headers: responseHeaders });
  };
}

export interface StackOptions {
  now?: () => Date;
  afterWrite?: (client: Queryable, ticket: Ticket) => Promise<void>;
  database?: Db;
  /** Who this "browser" signs in as, automatically; null: not signed in. Default: Tadiwa Chimukoko (analyst). */
  as?: AccountName | null;
  /** Clock for sessions (expiry tests). */
  sessionNow?: () => Date;
  idleMinutes?: number;
  limiter?: SignInLimiter;
}

/**
 * One "browser session": an API instance plus a browser ticket service
 * talking to it, with its own cookies. With `as`, it signs in as that demo
 * account before its first request, and again if its session is gone (the
 * database is erased between tests).
 */
export function createStack({
  now = () => NOW,
  afterWrite,
  database = db,
  as = 'tadiwa',
  sessionNow,
  idleMinutes,
  limiter = createSignInLimiter({ maxPerAccount: 10_000, maxPerAddress: 10_000 }),
}: StackOptions = {}) {
  const commands = createTicketCommands({ db: database, now, afterWrite, log: { warn: () => {} } });
  const auth = createAuthService({ db: database, now: sessionNow, idleMinutes, limiter });
  const app = buildApp({ commands, auth, db: database });
  const jar: CookieJar = new Map();
  const raw = injectFetch(app, jar);

  const signIn = (account: AccountName, password = TEST_PASSWORD) =>
    raw('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ACCOUNTS[account], password }),
    });

  const isSignIn = (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
    String(input instanceof Request ? input.url : input).endsWith('/api/session') && init?.method === 'POST';

  /** Signs in first if needed; if the session has gone (401), signs in again and retries once. */
  const fetchAs: typeof fetch = async (input, init) => {
    if (!as || isSignIn(input, init)) return raw(input, init);
    if (jar.size === 0) await signIn(as);
    const response = await raw(input, init);
    if (response.status !== 401) return response;
    await signIn(as);
    return raw(input, init);
  };

  const service = createTicketService({ fetch: fetchAs });

  /** app.inject with this browser's session cookie (signed in as `as`, if set). */
  const inject = async (options: InjectOptions | string) => {
    const opts: InjectOptions = typeof options === 'string' ? { url: options } : options;
    if (as && jar.size === 0) await signIn(as);
    const send = () => app.inject({ ...opts, headers: { ...opts.headers, ...(jar.size ? { cookie: cookieHeader(jar) } : {}) } });
    let response = await send();
    if (as && response.statusCode === 401 && !(opts.url === '/api/session' && opts.method === 'POST')) {
      await signIn(as);
      response = await send();
    }
    storeCookies(jar, response.headers['set-cookie']);
    return response;
  };

  afterAll(() => app.close());
  return { commands, auth, app, service, fetch: fetchAs, raw, inject, jar, signIn };
}

export type Stack = ReturnType<typeof createStack>;

/**
 * Wraps a ticket service the way the ticket page uses it: each action is
 * based on the ticket as currently loaded (`basedOn`, the latest event id),
 * unless the test supplies an older one.
 */
export function asAnalyst(service: TicketService) {
  const basis = async (id: string) => (await service.getTicketById(id))?.activityTimeline.at(-1)!.id ?? 'unknown';
  const wrap =
    (action: (id: string, input: unknown) => Promise<Ticket>) =>
    async (id: string, input: Record<string, unknown>): Promise<Ticket> =>
      action(id, { basedOn: await basis(id), ...input });
  return {
    ...service,
    basis,
    assignTicket: wrap(service.assignTicket),
    updateTicketStatus: wrap(service.updateTicketStatus),
    updateTicketPriority: wrap(service.updateTicketPriority),
    addInvestigationNote: wrap(service.addInvestigationNote),
    escalateTicket: wrap(service.escalateTicket),
    resumeInvestigation: wrap(service.resumeInvestigation),
    resolveTicket: wrap(service.resolveTicket),
    closeTicket: wrap(service.closeTicket),
  };
}

/** Row counts and the version sum: a fingerprint that changes whenever anything is written. */
export async function databaseFingerprint(database: Queryable = db): Promise<Record<string, number>> {
  const { rows } = await database.query<Record<string, string>>(`
    SELECT (SELECT count(*) FROM tickets) AS tickets,
           (SELECT coalesce(sum(version), 0) FROM tickets) AS versions,
           (SELECT count(*) FROM activity_events) AS events,
           (SELECT count(*) FROM investigation_notes) AS notes,
           (SELECT count(*) FROM escalations) AS escalations`);
  return Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, Number(v)]));
}
