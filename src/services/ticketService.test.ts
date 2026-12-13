import { describe, expect, it, vi } from 'vitest';
import { seedTickets } from '../data/tickets';
import { VALID_DRAFT } from '../test/fixtures';
import {
  AuthenticationRequiredError,
  PermissionDeniedError,
  TicketActionError,
  TicketServiceUnavailableError,
  TicketValidationError,
} from './ticketErrors';
import { createTicketService } from './ticketService';

// The browser ticket service as an HTTP client: requests it sends and how it
// interprets responses. (The same service against the real API and database:
// server/test/ticketService.db.test.ts.)

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function setup(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init });
    return handler(String(input), init);
  });
  return { calls, service: createTicketService({ fetch: fetch as unknown as typeof globalThis.fetch }) };
}

const ticket = seedTickets[12];
const error = (status: number, code: string, errors?: Record<string, string>) =>
  Response.json({ error: { code, message: 'Refused.' }, ...(errors && { errors }) }, { status });

describe('reads', () => {
  it('loads tickets, a ticket, analysts and the signed-in user from their endpoints', async () => {
    const { calls, service } = setup((url) =>
      url.endsWith('/tickets')
        ? Response.json({ tickets: [ticket] })
        : url.includes('/tickets/')
          ? Response.json({ ticket })
          : url.endsWith('/analysts')
            ? Response.json({ analysts: [] })
            : Response.json({ user: { id: 'USR-105', displayName: 'Tadiwa Chimukoko', role: 'analyst' } }),
    );
    expect(await service.listTickets()).toEqual([ticket]);
    expect(await service.getTicketById('INC-1013')).toEqual(ticket);
    expect(await service.listAnalysts()).toEqual([]);
    expect((await service.getSession())?.id).toBe('USR-105');
    expect(calls.map((c) => c.url)).toEqual(['/api/tickets', '/api/tickets/INC-1013', '/api/analysts', '/api/session']);
    expect(calls.every((c) => (c.init.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('encodes the ticket id in the path', async () => {
    const { calls, service } = setup(() => error(404, 'not_found'));
    expect(await service.getTicketById('INC-1013/../x?y')).toBeNull();
    expect(calls[0].url).toBe('/api/tickets/INC-1013%2F..%2Fx%3Fy');
  });

  it('returns null for an unknown or malformed ticket id', async () => {
    expect(await setup(() => error(404, 'not_found')).service.getTicketById('INC-4040')).toBeNull();
    expect(await setup(() => error(400, 'bad_request')).service.getTicketById('abc')).toBeNull();
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the database is unavailable (503)', () => error(503, 'unavailable')],
    ['the server fails (500)', () => error(500, 'internal_error')],
    ['the body is not JSON', () => new Response('<html>Bad gateway</html>', { status: 502 })],
    ['the body has the wrong shape', () => Response.json({ items: [] })],
  ])('reports the service as unavailable when %s', async (_, handler) => {
    await expect(setup(handler as Handler).service.listTickets()).rejects.toBeInstanceOf(TicketServiceUnavailableError);
  });

  it('lets a cancelled request (navigation) propagate as a cancellation, not an outage', async () => {
    const { service } = setup((_, init) => new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason))));
    const controller = new AbortController();
    const pending = service.listTickets({ signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.not.toBeInstanceOf(TicketServiceUnavailableError);
  });

  it('gives up on a request that takes too long', async () => {
    const fetch = (_: unknown, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
    const service = createTicketService({ fetch: fetch as unknown as typeof globalThis.fetch, timeoutMs: 20 });
    await expect(service.listTickets()).rejects.toBeInstanceOf(TicketServiceUnavailableError);
  });
});

describe('createTicket', () => {
  it('posts the draft as JSON and returns the stored ticket', async () => {
    const { calls, service } = setup(() => Response.json({ ticket }, { status: 201 }));
    expect(await service.createTicket(VALID_DRAFT)).toEqual(ticket);
    expect(calls[0]).toMatchObject({ url: '/api/tickets', init: { method: 'POST', body: JSON.stringify(VALID_DRAFT) } });
    expect(new Headers(calls[0].init.headers).get('Content-Type')).toBe('application/json');
  });

  it('turns refused fields into TicketValidationError', async () => {
    const { service } = setup(() => error(422, 'validation_failed', { title: 'Enter a title.' }));
    await expect(service.createTicket(VALID_DRAFT)).rejects.toMatchObject({ name: 'TicketValidationError', errors: { title: 'Enter a title.' } });
  });

  it('reports other failures as unavailable (the form keeps its entries)', async () => {
    await expect(setup(() => error(503, 'unavailable')).service.createTicket(VALID_DRAFT)).rejects.toBeInstanceOf(TicketServiceUnavailableError);
    await expect(setup(() => error(500, 'internal_error')).service.createTicket(VALID_DRAFT)).rejects.not.toBeInstanceOf(TicketValidationError);
  });
});

describe('analyst actions', () => {
  it.each([
    ['assignTicket', 'assignment'],
    ['updateTicketStatus', 'status'],
    ['updateTicketPriority', 'priority'],
    ['addInvestigationNote', 'notes'],
    ['escalateTicket', 'escalations'],
    ['resumeInvestigation', 'resume'],
    ['resolveTicket', 'resolution'],
    ['closeTicket', 'closure'],
  ] as const)('%s posts to /api/tickets/:id/%s', async (method, endpoint) => {
    const { calls, service } = setup(() => Response.json({ ticket }));
    const input = { reason: 'Because.', basedOn: 'INC-1013-E05' };
    expect(await service[method]('INC-1013', input)).toEqual(ticket);
    expect(calls[0]).toMatchObject({ url: `/api/tickets/INC-1013/${endpoint}`, init: { method: 'POST', body: JSON.stringify(input) } });
  });

  it.each([
    [422, 'rejected'],
    [409, 'stale'],
    [404, 'not_found'],
  ] as const)('turns a %i response into TicketActionError (%s) with its field messages', async (status, reason) => {
    const { service } = setup(() => error(status, reason, { form: 'Explained.' }));
    const attempt = service.assignTicket('INC-1013', { analystId: 'AN-101', basedOn: 'x' });
    await expect(attempt).rejects.toBeInstanceOf(TicketActionError);
    await expect(attempt).rejects.toMatchObject({ reason, errors: { form: 'Explained.' } });
  });

  it('ignores anything in an error body that is not a field message', async () => {
    const { service } = setup(() => Response.json({ error: { code: 'rejected', message: 'x' }, errors: { form: 'Shown.', stack: { at: 1 } } }, { status: 422 }));
    await expect(service.assignTicket('INC-1013', {})).rejects.toMatchObject({ errors: { form: 'Shown.' } });
  });

  it('reports an outage as unavailable, never as a refusal', async () => {
    for (const handler of [() => Promise.reject(new TypeError('Failed to fetch')), () => error(503, 'unavailable'), () => error(500, 'internal_error')]) {
      await expect(setup(handler as Handler).service.closeTicket('INC-1012', {})).rejects.toBeInstanceOf(TicketServiceUnavailableError);
    }
  });

  it('keeps no local copy of ticket data', async () => {
    const { calls, service } = setup(() => Response.json({ tickets: [ticket] }));
    await service.listTickets();
    await service.listTickets();
    expect(calls).toHaveLength(2); // every read goes to the API
    expect(typeof globalThis.localStorage).toBe('undefined');
  });
});

describe('sessions', () => {
  const user = { id: 'USR-301', email: 'tatenda.mhlanga@resolvedesk.example', displayName: 'Tatenda Mhlanga', role: 'requester', jobTitle: 'Laboratory Technologist', analystId: null };

  it('signs in with the credentials as JSON and returns the user', async () => {
    const { calls, service } = setup(() => Response.json({ user }));
    expect(await service.signIn('tatenda.mhlanga@resolvedesk.example', 'secret-passphrase')).toEqual({ ok: true, user });
    expect(calls[0]).toMatchObject({ url: '/api/session', init: { method: 'POST', credentials: 'same-origin' } });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: 'tatenda.mhlanga@resolvedesk.example', password: 'secret-passphrase' });
  });

  it('explains refused and rate-limited sign-ins without saying which part was wrong', async () => {
    expect(await setup(() => error(401, 'invalid_credentials')).service.signIn('a@b.example', 'x')).toEqual({
      ok: false,
      message: 'The email or password is incorrect.',
    });
    expect(await setup(() => error(429, 'too_many_attempts')).service.signIn('a@b.example', 'x')).toEqual({
      ok: false,
      message: 'Too many sign-in attempts. Wait a few minutes, then try again.',
    });
    await expect(setup(() => error(503, 'unavailable')).service.signIn('a@b.example', 'x')).rejects.toBeInstanceOf(TicketServiceUnavailableError);
  });

  it('reports no session as null, and signs out with DELETE', async () => {
    expect(await setup(() => Response.json({ user: null })).service.getSession()).toBeNull();
    expect(await setup(() => error(401, 'unauthenticated')).service.getSession()).toBeNull();
    const { calls, service } = setup(() => new Response(null, { status: 204 }));
    await service.signOut();
    expect(calls[0]).toMatchObject({ url: '/api/session', init: { method: 'DELETE' } });
  });

  it('turns 401 into AuthenticationRequiredError and 403 into PermissionDeniedError for every other request', async () => {
    for (const [status, type] of [
      [401, AuthenticationRequiredError],
      [403, PermissionDeniedError],
    ] as const) {
      const { service } = setup(() => error(status, status === 401 ? 'unauthenticated' : 'forbidden'));
      await expect(service.listTickets()).rejects.toBeInstanceOf(type);
      await expect(service.getTicketById('INC-1021')).rejects.toBeInstanceOf(type);
      await expect(service.listMyTickets()).rejects.toBeInstanceOf(type);
      await expect(service.getMyTicket('INC-1021')).rejects.toBeInstanceOf(type);
      await expect(service.createTicket(VALID_DRAFT)).rejects.toBeInstanceOf(type);
      await expect(service.resolveTicket('INC-1021', {})).rejects.toBeInstanceOf(type);
    }
  });

  it('reads the requester endpoints', async () => {
    const { calls, service } = setup((url) => (url.endsWith('/my/tickets') ? Response.json({ tickets: [] }) : error(404, 'not_found')));
    expect(await service.listMyTickets()).toEqual([]);
    expect(await service.getMyTicket('INC-1021')).toBeNull();
    expect(calls.map((c) => c.url)).toEqual(['/api/my/tickets', '/api/my/tickets/INC-1021']);
  });

  it('keeps nothing about the session in browser storage', async () => {
    const storage = { setItem: vi.fn(), getItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    try {
      await setup(() => Response.json({ user })).service.signIn('tatenda.mhlanga@resolvedesk.example', 'secret-passphrase');
      expect(storage.setItem).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
