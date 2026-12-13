import { createHash } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AUTH_MESSAGES } from '../../src/auth/permissions';
import { AuthenticationRequiredError } from '../../src/services/ticketErrors';
import { VALID_DRAFT } from '../../src/test/fixtures';
import { buildApp } from '../app';
import { createAuthService } from '../auth/authService';
import { hashPassword, passwordPolicyError, verifyPassword } from '../auth/passwords';
import { createSignInLimiter } from '../auth/rateLimit';
import { loggerOptions } from '../logging';
import { createTicketCommands } from '../ticketCommands';
import { ACCOUNTS, NOW, TEST_HASH_PARAMS, TEST_PASSWORD, USERS, createStack, databaseFingerprint, db, resetTestDatabase } from './harness';

/** Authentication: passwords, sign-in, sessions, sign-out, expiry and the protections around them. */

beforeEach(resetTestDatabase);

const COOKIE = 'resolvedesk_session';
const json = { 'content-type': 'application/json' };

/** A browser that is not signed in. */
const anonymous = () => createStack({ as: null });

const signInRequest = (email: string, password: string, headers: Record<string, string> = {}) => ({
  method: 'POST' as const,
  url: '/api/session',
  payload: { email, password },
  headers: { ...json, ...headers },
});

const sessionCookie = (setCookie: string | string[] | undefined) => [setCookie ?? []].flat().find((c) => c.startsWith(`${COOKIE}=`)) ?? '';
const tokenOf = (setCookie: string | string[] | undefined) => /^[^=]+=([^;]*)/.exec(sessionCookie(setCookie))?.[1] ?? '';
const sha256 = (token: string) => createHash('sha256').update(token).digest();

const sessionCount = async () => Number((await db.query<{ n: string }>('SELECT count(*) AS n FROM sessions')).rows[0].n);

describe('password hashing', () => {
  it('stores scrypt hashes with a unique salt, never the password', async () => {
    const [a, b] = [await hashPassword('correct horse battery', TEST_HASH_PARAMS), await hashPassword('correct horse battery', TEST_HASH_PARAMS)];
    expect(a).toMatch(/^scrypt\$1024\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain('correct horse');
    expect(await verifyPassword('correct horse battery', a)).toBe(true);
    expect(await verifyPassword('correct horse batterY', a)).toBe(false);
  });

  it('uses a strong default cost', async () => {
    expect(await hashPassword('another passphrase')).toMatch(/^scrypt\$32768\$8\$3\$/);
  });

  it('rejects malformed or out-of-range stored hashes instead of trusting them', async () => {
    const good = await hashPassword('correct horse battery', TEST_HASH_PARAMS);
    for (const bad of ['', 'plaintext', good.replace('scrypt$1024', 'scrypt$1000'), good.replace('scrypt$1024', `scrypt$${2 ** 24}`), good.slice(0, -10)]) {
      expect(await verifyPassword('correct horse battery', bad)).toBe(false);
    }
  });

  it('enforces a minimum length', () => {
    expect(passwordPolicyError('short')).toMatch(/at least 12/);
    expect(passwordPolicyError('twelve chars')).toBeNull();
  });

  it('seeds each demo account with its own hash, and no plaintext anywhere', async () => {
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM users');
    expect(rows).toHaveLength(9);
    expect(new Set(rows.map((r) => r.password_hash)).size).toBe(9);
    for (const { password_hash } of rows) {
      expect(password_hash).toMatch(/^scrypt\$/);
      expect(password_hash).not.toContain(TEST_PASSWORD);
      expect(await verifyPassword(TEST_PASSWORD, password_hash)).toBe(true);
    }
  });
});

describe('signing in', () => {
  it('starts a server-side session in an HttpOnly, SameSite=Strict cookie and returns the user, never credentials', async () => {
    const { app } = anonymous();
    const response = await app.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ user: USERS.tadiwa });
    expect(response.body).not.toMatch(/scrypt|password/i);

    const cookie = sessionCookie(response.headers['set-cookie']);
    expect(cookie).toMatch(new RegExp(`^${COOKIE}=[\\w-]{43}; Path=/; HttpOnly; SameSite=Strict$`));
    // The database stores only a hash of the token.
    const token = tokenOf(response.headers['set-cookie']);
    const { rows } = await db.query<{ user_id: string; token_hash: Buffer }>('SELECT user_id, token_hash FROM sessions');
    expect(rows).toEqual([{ user_id: 'USR-105', token_hash: sha256(token) }]);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('marks the cookie Secure with the __Host- prefix when configured for HTTPS (production)', async () => {
    const prod = buildApp({ commands: createTicketCommands({ db }), auth: createAuthService({ db }), db, secureCookies: true });
    afterAll(() => prod.close());
    const response = await prod.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD));
    const cookie = [response.headers['set-cookie']].flat()[0]!;
    expect(cookie).toMatch(/^__Host-resolvedesk_session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Secure$/);
  });

  it('accepts the email in any case and with surrounding spaces', async () => {
    expect((await anonymous().app.inject(signInRequest('  Tadiwa.Chimukoko@ResolveDesk.EXAMPLE ', TEST_PASSWORD))).statusCode).toBe(200);
  });

  it('refuses a wrong password, an unknown account and an inactive account with the same answer', async () => {
    await db.query(`UPDATE users SET active = false WHERE id = 'USR-104'`);
    const { app } = anonymous();
    const answers = [];
    for (const [email, password] of [
      [ACCOUNTS.tadiwa, 'not-the-password-1'],
      ['nobody@resolvedesk.example', TEST_PASSWORD],
      ['tinashe.mupfumi@resolvedesk.example', TEST_PASSWORD],
    ]) {
      const response = await app.inject(signInRequest(email, password));
      expect(response.statusCode).toBe(401);
      expect(tokenOf(response.headers['set-cookie'])).toBe('');
      answers.push(response.json());
    }
    expect(answers).toEqual(Array(3).fill({ error: { code: 'invalid_credentials', message: AUTH_MESSAGES.invalidCredentials } }));
    expect(await sessionCount()).toBe(0);
  });

  it('refuses malformed sign-in requests (400)', async () => {
    const { app } = anonymous();
    for (const payload of [{}, { email: ACCOUNTS.tadiwa }, { email: ACCOUNTS.tadiwa, password: 'x'.repeat(300) }, { email: 1, password: 2 }]) {
      expect((await app.inject({ method: 'POST', url: '/api/session', payload, headers: json })).statusCode).toBe(400);
    }
  });

  it('replaces any existing session (no session fixation)', async () => {
    const stack = anonymous();
    await stack.signIn('tadiwa');
    const first = stack.jar.get(COOKIE)!;
    await stack.signIn('tadiwa');
    expect(stack.jar.get(COOKIE)).not.toBe(first);
    expect(await sessionCount()).toBe(1);
    const reused = await stack.app.inject({ url: '/api/tickets', headers: { cookie: `${COOKIE}=${first}` } });
    expect(reused.statusCode).toBe(401);
    expect((await stack.app.inject({ url: '/api/session', headers: { cookie: `${COOKIE}=${first}` } })).json()).toEqual({ user: null });
  });
});

describe('sessions', () => {
  it('report the signed-in user, and persist across requests and new pages with the same cookie', async () => {
    const stack = anonymous();
    await stack.signIn('tatenda');
    for (let i = 0; i < 3; i++) expect(await stack.service.getSession()).toEqual(USERS.tatenda);
    // A new "page" (new service instance) with the same browser cookies.
    const again = await stack.app.inject({ url: '/api/session', headers: { cookie: `${COOKIE}=${stack.jar.get(COOKIE)}` } });
    expect(again.json()).toEqual({ user: USERS.tatenda });
  });

  it('report no user without a session, and clear an unknown session cookie', async () => {
    const { app, service } = anonymous();
    expect(await service.getSession()).toBeNull();
    const none = await app.inject('/api/session');
    expect(none.statusCode).toBe(200);
    expect(none.json()).toEqual({ user: null });
    for (const url of ['/api/session', '/api/tickets']) {
      const forged = await app.inject({ url, headers: { cookie: `${COOKIE}=${'A'.repeat(43)}` } });
      expect(forged.statusCode).toBe(url === '/api/session' ? 200 : 401);
      expect(sessionCookie(forged.headers['set-cookie'])).toContain('Max-Age=0');
    }
  });

  it('keep several sessions independent (two browsers, two users)', async () => {
    const [a, b] = [anonymous(), anonymous()];
    await a.signIn('tadiwa');
    await b.signIn('tatenda');
    expect(await a.service.getSession()).toEqual(USERS.tadiwa);
    expect(await b.service.getSession()).toEqual(USERS.tatenda);
    await a.service.signOut();
    expect(await a.service.getSession()).toBeNull();
    expect(await b.service.getSession()).toEqual(USERS.tatenda);
  });

  it('end after the idle timeout; activity extends them', async () => {
    let clock = NOW.getTime();
    const stack = createStack({ as: null, sessionNow: () => new Date(clock), idleMinutes: 30 });
    await stack.signIn('tadiwa');
    clock += 25 * 60_000;
    expect(await stack.service.getSession()).toEqual(USERS.tadiwa);
    clock += 25 * 60_000; // 50 minutes after sign-in, 25 after the last request
    expect(await stack.service.getSession()).toEqual(USERS.tadiwa);
    clock += 31 * 60_000;
    expect(await stack.service.getSession()).toBeNull();
    await expect(stack.service.listTickets()).rejects.toBeInstanceOf(AuthenticationRequiredError);
  });

  it('end after the absolute lifetime however active', async () => {
    let clock = NOW.getTime();
    const auth = createAuthService({ db, now: () => new Date(clock), idleMinutes: 30, absoluteHours: 1 });
    const result = await auth.signIn(ACCOUNTS.tadiwa, TEST_PASSWORD, '127.0.0.1');
    if (!result.ok) throw new Error('sign-in failed');
    for (let minutes = 20; minutes < 60; minutes += 20) {
      clock = NOW.getTime() + minutes * 60_000;
      expect(await auth.authenticate(result.token)).toEqual(USERS.tadiwa);
    }
    clock = NOW.getTime() + 61 * 60_000;
    expect(await auth.authenticate(result.token)).toBeNull();
  });

  it('end when the account is deactivated', async () => {
    const stack = anonymous();
    await stack.signIn('tadiwa');
    await db.query(`UPDATE users SET active = false WHERE id = 'USR-105'`);
    expect(await stack.service.getSession()).toBeNull();
  });

  it('are removed once expired, when someone next signs in', async () => {
    let clock = NOW.getTime();
    const stack = createStack({ as: null, sessionNow: () => new Date(clock), idleMinutes: 30 });
    await stack.signIn('tadiwa');
    clock += 2 * 60 * 60_000;
    await stack.signIn('rutendo');
    const { rows } = await db.query<{ user_id: string }>('SELECT user_id FROM sessions');
    expect(rows).toEqual([{ user_id: 'USR-101' }]);
  });
});

describe('signing out', () => {
  it('ends the session on the server and clears the cookie; the old cookie no longer works', async () => {
    const stack = anonymous();
    await stack.signIn('tadiwa');
    const token = stack.jar.get(COOKIE)!;
    const response = await stack.app.inject({ method: 'DELETE', url: '/api/session', headers: { cookie: `${COOKIE}=${token}` } });
    expect(response.statusCode).toBe(204);
    expect(sessionCookie(response.headers['set-cookie'])).toMatch(/^resolvedesk_session=; Path=\/; HttpOnly; SameSite=Strict; Max-Age=0$/);
    expect(await sessionCount()).toBe(0);
    expect((await stack.app.inject({ url: '/api/session', headers: { cookie: `${COOKIE}=${token}` } })).json()).toEqual({ user: null });
    for (const url of ['/api/tickets', '/api/my/tickets']) {
      expect((await stack.app.inject({ url, headers: { cookie: `${COOKIE}=${token}` } })).statusCode).toBe(401);
    }
  });

  it('is harmless without a session', async () => {
    expect((await anonymous().app.inject({ method: 'DELETE', url: '/api/session' })).statusCode).toBe(204);
  });
});

describe('protected endpoints without a session', () => {
  it.each([
    ['GET', '/api/tickets'],
    ['GET', '/api/tickets/INC-1021'],
    ['GET', '/api/analysts'],
    ['GET', '/api/my/tickets'],
    ['GET', '/api/my/tickets/INC-1021'],
    ['GET', '/api/users'],
    ['POST', '/api/tickets'],
    ['POST', '/api/tickets/INC-1021/assignment'],
    ['POST', '/api/tickets/INC-1021/status'],
    ['POST', '/api/tickets/INC-1021/priority'],
    ['POST', '/api/tickets/INC-1021/notes'],
    ['POST', '/api/tickets/INC-1021/escalations'],
    ['POST', '/api/tickets/INC-1021/resume'],
    ['POST', '/api/tickets/INC-1021/resolution'],
    ['POST', '/api/tickets/INC-1021/closure'],
  ] as const)('%s %s answers 401 and changes nothing', async (method, url) => {
    const before = await databaseFingerprint();
    const response = await anonymous().app.inject({ method, url, payload: method === 'POST' ? { ...VALID_DRAFT, basedOn: 'x' } : undefined });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: { code: 'unauthenticated', message: AUTH_MESSAGES.unauthenticated } });
    expect(await databaseFingerprint()).toEqual(before);
  });

  it('the health check stays public', async () => {
    expect((await anonymous().app.inject('/api/health')).statusCode).toBe(200);
  });
});

describe('cross-site request forgery', () => {
  it('refuses state-changing requests from other sites, even with a valid session', async () => {
    const stack = createStack();
    await stack.inject('/api/session'); // signs in
    const cookie = `${COOKIE}=${stack.jar.get(COOKIE)}`;
    const before = await databaseFingerprint();
    const attempts: Record<string, string>[] = [{ origin: 'https://attacker.example' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }];
    for (const headers of attempts) {
      const create = await stack.app.inject({ method: 'POST', url: '/api/tickets', payload: VALID_DRAFT, headers: { ...json, cookie, ...headers } });
      expect(create.statusCode).toBe(403);
      const signOut = await stack.app.inject({ method: 'DELETE', url: '/api/session', headers: { cookie, ...headers } });
      expect(signOut.statusCode).toBe(403);
      const signIn = await stack.app.inject(signInRequest(ACCOUNTS.tatenda, TEST_PASSWORD, headers));
      expect(signIn.statusCode).toBe(403);
    }
    expect(await databaseFingerprint()).toEqual(before);
    expect(await sessionCount()).toBe(1);
  });

  it('accepts same-origin requests', async () => {
    const stack = createStack();
    await stack.inject('/api/session');
    const response = await stack.inject({ method: 'POST', url: '/api/tickets', payload: VALID_DRAFT, headers: { ...json, 'sec-fetch-site': 'same-origin' } });
    expect(response.statusCode).toBe(201);
  });
});

describe('repeated failed sign-ins', () => {
  it('are limited per account and address (429 with Retry-After); other accounts still work', async () => {
    let clock = 0;
    const stack = createStack({ as: null, limiter: createSignInLimiter({ maxPerAccount: 3, maxPerAddress: 10, windowMs: 60_000, now: () => clock }) });
    for (let i = 0; i < 3; i++) expect((await stack.app.inject(signInRequest(ACCOUNTS.tadiwa, 'wrong-password-123'))).statusCode).toBe(401);
    const limited = await stack.app.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD));
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBe('60');
    expect(limited.json()).toEqual({ error: { code: 'too_many_attempts', message: AUTH_MESSAGES.tooManyAttempts } });
    expect((await stack.app.inject(signInRequest(ACCOUNTS.tatenda, TEST_PASSWORD))).statusCode).toBe(200);
    clock += 61_000;
    expect((await stack.app.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD))).statusCode).toBe(200);
  });

  it('are limited per address across accounts', async () => {
    const stack = createStack({ as: null, limiter: createSignInLimiter({ maxPerAccount: 100, maxPerAddress: 4 }) });
    for (let i = 0; i < 4; i++) await stack.app.inject(signInRequest(`guess${i}@resolvedesk.example`, 'wrong-password-123'));
    expect((await stack.app.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD))).statusCode).toBe(429);
  });
});

describe('logs', () => {
  it('never contain passwords or session tokens', async () => {
    const lines: string[] = [];
    const logged = buildApp({
      commands: createTicketCommands({ db }),
      auth: createAuthService({ db }),
      db,
      logger: loggerOptions('debug', { write: (line) => lines.push(line) }),
    });
    afterAll(() => logged.close());
    await logged.inject(signInRequest(ACCOUNTS.tadiwa, 'a-wrong-password-77'));
    const ok = await logged.inject(signInRequest(ACCOUNTS.tadiwa, TEST_PASSWORD));
    const token = tokenOf(ok.headers['set-cookie']);
    await logged.inject({ url: '/api/tickets', headers: { cookie: `${COOKIE}=${token}` } });
    await logged.inject({ method: 'DELETE', url: '/api/session', headers: { cookie: `${COOKIE}=${token}` } });
    const output = lines.join('\n');
    expect(output).toContain('signed in');
    expect(output).toContain('sign-in failed');
    for (const secret of [TEST_PASSWORD, 'a-wrong-password-77', token]) expect(output).not.toContain(secret);
  });
});
