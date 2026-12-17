import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedTickets } from '../../src/data/tickets';
import { UNAVAILABLE_MESSAGE } from '../../src/services/ticketErrors';
import { VALID_DRAFT } from '../../src/test/fixtures';
import { BODY_LIMIT_BYTES, buildApp } from '../app';
import { createAuthService, type AuthService } from '../auth/authService';
import { createPool } from '../db/pool';
import { MISSING_BASIS_MESSAGE, createTicketCommands, type TicketCommands } from '../ticketCommands';
import { USERS, createStack, databaseFingerprint, db, resetTestDatabase } from './harness';

/** The HTTP API: endpoints, status codes and the security baseline. */

const { inject } = createStack();
/** An authentication service that treats every request as Tadiwa's (for apps built with stub commands). */
const tadiwaAuth = { authenticate: async () => USERS.tadiwa } as unknown as AuthService;
beforeEach(resetTestDatabase);

const basis = (id: string) => seedTickets.find((t) => t.id === id)!.activityTimeline.at(-1)!.id;
const post = (url: string, payload: unknown, headers: Record<string, string> = {}) =>
  inject({ method: 'POST', url, payload: payload as object, headers: { 'content-type': 'application/json', ...headers } });

describe('read endpoints', () => {
  it('serve tickets, a ticket, analysts and the signed-in user', async () => {
    expect((await inject('/api/tickets')).json().tickets).toHaveLength(24);
    expect((await inject('/api/tickets/inc-1013')).json().ticket.id).toBe('INC-1013');
    expect((await inject('/api/analysts')).json().analysts).toHaveLength(6);
    expect((await inject('/api/session')).json().user).toMatchObject({ id: 'USR-105', displayName: 'Tadiwa Chimukoko', analystId: 'AN-105' });
    expect((await inject('/api/health')).json()).toEqual({ status: 'ok' });
  });

  it('return 404 for an unknown ticket and 400 for a malformed id', async () => {
    const missing = await inject('/api/tickets/INC-4040');
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: { code: 'not_found', message: 'Ticket INC-4040 was not found.' } });
    expect((await inject("/api/tickets/INC-1001' OR '1'='1")).statusCode).toBe(400);
  });

  it('are never cached', async () => {
    expect((await inject('/api/tickets')).headers['cache-control']).toBe('no-store');
  });
});

describe('write endpoints', () => {
  it('create a ticket (201) and refuse an invalid draft with field errors (422)', async () => {
    const created = await post('/api/tickets', VALID_DRAFT);
    expect(created.statusCode).toBe(201);
    expect(created.json().ticket).toMatchObject({ id: 'INC-1025', status: 'New' });

    const refused = await post('/api/tickets', { ...VALID_DRAFT, title: '' });
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ error: { code: 'validation_failed' }, errors: { title: expect.any(String) } });
  });

  it('apply each workflow step at its own endpoint', async () => {
    const response = await post('/api/tickets/INC-1023/assignment', { analystId: 'AN-101', basedOn: basis('INC-1023') });
    expect(response.statusCode).toBe(200);
    expect(response.json().ticket).toMatchObject({ assignedAnalystId: 'AN-101' });
  });

  it('map refusals to 422 (rules), 409 (stale) and 404 (unknown ticket)', async () => {
    const rejected = await post('/api/tickets/INC-1013/status', { status: 'Closed', reason: 'x', basedOn: basis('INC-1013') });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json()).toMatchObject({ error: { code: 'rejected' }, errors: { status: expect.any(String) } });

    const stale = await post('/api/tickets/INC-1013/notes', { title: 'Queue reviewed', details: 'Outbound queue reviewed for the ED.', basedOn: 'INC-1013-E01' });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ error: { code: 'stale' }, errors: { form: expect.stringContaining('This ticket changed after this form was opened') } });

    const unknown = await post('/api/tickets/INC-4040/notes', { title: 'Queue reviewed', details: 'Outbound queue reviewed.', basedOn: 'x' });
    expect(unknown.statusCode).toBe(404);
  });

  it('require every change to say which state it was based on', async () => {
    const response = await post('/api/tickets/INC-1013/notes', { title: 'Queue reviewed', details: 'Outbound queue reviewed for the ED.' });
    expect(response.statusCode).toBe(422);
    expect(response.json().errors).toEqual({ form: MISSING_BASIS_MESSAGE });
  });

  it('offer no generic update: other methods and paths do not exist', async () => {
    const fingerprint = await databaseFingerprint();
    for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
      const response = await inject({ method, url: '/api/tickets/INC-1013', payload: { status: 'Closed' } });
      expect(response.statusCode).toBe(404);
    }
    expect((await post('/api/tickets/INC-1013', { status: 'Closed' })).statusCode).toBe(404);
    expect((await post('/api/tickets/INC-1013/update', { status: 'Closed' })).statusCode).toBe(404);
    expect((await post('/api/tickets/INC-1013/reset', {})).statusCode).toBe(404);
    expect(await databaseFingerprint()).toEqual(fingerprint);
  });

  it('ignore fields a workflow step does not use (no mass assignment)', async () => {
    const response = await post('/api/tickets/INC-1013/notes', {
      title: 'Queue reviewed',
      details: 'Outbound queue reviewed for the ED.',
      basedOn: basis('INC-1013'),
      status: 'Closed',
      assignedAnalystId: 'AN-101',
      rootCause: 'Injected',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().ticket).toMatchObject({ status: 'In Progress', rootCause: null });
  });
});

describe('input safety', () => {
  it('treats SQL-like text as plain text', async () => {
    const title = "Robert'); DROP TABLE tickets;-- test";
    const response = await post('/api/tickets', { ...VALID_DRAFT, title });
    expect(response.statusCode).toBe(201);
    expect(response.json().ticket.title).toBe(title);
    expect((await databaseFingerprint()).tickets).toBe(25);
  });

  it('refuses bodies that are not flat objects of strings (400)', async () => {
    for (const payload of [[1, 2], { title: { nested: true } }, { title: 42 }]) {
      const response = await post('/api/tickets', payload);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: { code: 'bad_request', message: 'The request was not valid.' } });
    }
  });

  it('refuses malformed JSON with a safe message', async () => {
    const response = await inject({ method: 'POST', url: '/api/tickets', payload: '{"title": ', headers: { 'content-type': 'application/json' } });
    expect(response.statusCode).toBe(400);
    expect(response.body).not.toMatch(/stack|at .*\.ts|SyntaxError/);
  });

  it('refuses non-JSON content types (415), including text/plain', async () => {
    for (const type of ['text/plain', 'application/x-www-form-urlencoded']) {
      const response = await inject({ method: 'POST', url: '/api/tickets', payload: 'title=x', headers: { 'content-type': type } });
      expect(response.statusCode).toBe(415);
    }
  });

  it(`refuses bodies larger than ${BODY_LIMIT_BYTES / 1024} KB (413)`, async () => {
    const response = await post('/api/tickets', { ...VALID_DRAFT, description: 'x'.repeat(BODY_LIMIT_BYTES) });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual({ error: { code: 'payload_too_large', message: 'The request is too large.' } });
  });
});

describe('cross-origin protection and headers', () => {
  it('refuses changes from another origin and sends no CORS headers by default', async () => {
    const fingerprint = await databaseFingerprint();
    const response = await post('/api/tickets', VALID_DRAFT, { origin: 'https://attacker.example' });
    expect(response.statusCode).toBe(403);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    const preflight = await inject({ method: 'OPTIONS', url: '/api/tickets', headers: { origin: 'https://attacker.example' } });
    expect(preflight.statusCode).toBe(403);
    expect(await databaseFingerprint()).toEqual(fingerprint);
  });

  it('accepts same-origin changes (the browser sends Origin on POST)', async () => {
    const response = await post('/api/tickets', VALID_DRAFT, { origin: 'http://localhost:80', host: 'localhost:80' });
    expect(response.statusCode).toBe(201);
  });

  it('allows only the origins listed in CORS_ORIGINS', async () => {
    const commands = createTicketCommands({ db, log: { warn: () => {} } });
    const cors = buildApp({ commands, auth: createAuthService({ db }), db, corsOrigins: ['https://portfolio.example'] });
    afterAll(() => cors.close());
    const preflight = await cors.inject({ method: 'OPTIONS', url: '/api/tickets', headers: { origin: 'https://portfolio.example' } });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers).toMatchObject({ 'access-control-allow-origin': 'https://portfolio.example', 'access-control-allow-methods': 'GET, POST, DELETE' });
    const read = await cors.inject({ url: '/api/tickets', headers: { origin: 'https://portfolio.example' } });
    expect(read.headers['access-control-allow-origin']).toBe('https://portfolio.example');
    const other = await cors.inject({ url: '/api/tickets', headers: { origin: 'https://other.example' } });
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sends security headers', async () => {
    const { headers } = await inject('/api/tickets');
    expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
  });
});

describe('failures', () => {
  it('report an unreachable database as 503 with the user-facing message, and nothing else', async () => {
    const unreachable = createPool('postgres://resolvedesk:unused@127.0.0.1:1/resolvedesk_test', { max: 1 });
    const offline = buildApp({
      commands: createTicketCommands({ db: unreachable }),
      auth: createAuthService({ db: unreachable }),
      db: unreachable,
    });
    // A browser that was signed in before the outage still sends its session cookie.
    const cookie = `resolvedesk_session=${'s'.repeat(43)}`;
    try {
      for (const request of [
        offline.inject({ url: '/api/tickets', headers: { cookie } }),
        offline.inject('/api/health'),
        offline.inject({ method: 'POST', url: '/api/tickets/INC-1013/notes', payload: { title: 'x', details: 'y', basedOn: 'z' }, headers: { cookie } }),
        offline.inject({ method: 'POST', url: '/api/session', payload: { email: 'tadiwa.chimukoko@resolvedesk.example', password: 'x' } }),
      ]) {
        const response = await request;
        expect(response.statusCode).toBe(503);
        expect(response.json()).toEqual({ error: { code: 'unavailable', message: UNAVAILABLE_MESSAGE } });
      }
    } finally {
      await offline.close();
      await unreachable.end();
    }
  });

  it('never expose internal error details or stack traces', async () => {
    const broken = {
      listTickets: async () => {
        throw new Error('relation "secret_table" does not exist at /srv/internal/path.ts:42');
      },
    } as unknown as TicketCommands;
    const failing = buildApp({ commands: broken, auth: tadiwaAuth, db });
    try {
      const response = await failing.inject('/api/tickets');
      expect(response.statusCode).toBe(500);
      expect(response.json()).toEqual({
        error: { code: 'internal_error', message: 'The server could not complete the request. Nothing was changed.' },
      });
      expect(response.body).not.toMatch(/secret_table|internal\/path|stack/);
    } finally {
      await failing.close();
    }
  });

  it('answer unknown API paths with a JSON 404', async () => {
    const response = await inject('/api/nothing-here');
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: { code: 'not_found', message: 'Not found.' } });
  });
});

describe('serving the built frontend (production)', () => {
  it('serves the app shell with a Content-Security-Policy for client-side routes, but never for /api', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'resolvedesk-client-'));
    await mkdir(join(dir, 'assets'));
    await writeFile(join(dir, 'index.html'), '<!doctype html><title>ResolveDesk</title><div id="root"></div>');
    await writeFile(join(dir, 'assets', 'app-abc123.js'), 'console.log(1)');
    const commands = createTicketCommands({ db, log: { warn: () => {} } });
    const prod = buildApp({ commands, auth: createAuthService({ db }), db, clientDir: dir });
    try {
      for (const url of ['/', '/tickets', '/tickets/INC-1013']) {
        const page = await prod.inject(url);
        expect(page.statusCode).toBe(200);
        expect(page.headers['content-type']).toMatch(/text\/html/);
        expect(page.headers['content-security-policy']).toContain("script-src 'self'");
        expect(page.headers['content-security-policy']).toContain("frame-ancestors 'none'");
        // Never stored, so Back after signing out cannot show a cached page.
        expect(page.headers['cache-control']).toBe('no-store');
      }
      const asset = await prod.inject('/assets/app-abc123.js');
      expect(asset.statusCode).toBe(200);
      expect(asset.headers['cache-control']).toContain('immutable');
      expect((await prod.inject('/api/unknown')).json()).toEqual({ error: { code: 'not_found', message: 'Not found.' } });
      expect((await prod.inject('/.env')).body).not.toContain('POSTGRES');
    } finally {
      await prod.close();
      await rm(dir, { recursive: true });
    }
  });
});
