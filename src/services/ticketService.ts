import { AUTH_MESSAGES, type AuthUser } from '../auth/permissions';
import { IS_DEMO } from '../config/runtime';
import { demoTicketService } from '../demo/demoTicketService';
import type { Ticket } from '../types/ticket';
import type { RequesterTicket } from '../utils/requesterView';
import {
  API_ROUTES,
  mutationPath,
  myTicketPath,
  ticketPath,
  type AnalystsResponse,
  type ApiErrorBody,
  type RequesterTicketResponse,
  type RequesterTicketsResponse,
  type SessionResponse,
  type TicketMutationEndpoint,
  type TicketResponse,
  type TicketsResponse,
  type UsersResponse,
} from './apiContract';
import {
  AuthenticationRequiredError,
  PermissionDeniedError,
  TicketActionError,
  TicketServiceUnavailableError,
  TicketValidationError,
  type ActionRejection,
} from './ticketErrors';

export {
  AuthenticationRequiredError,
  PermissionDeniedError,
  TicketActionError,
  TicketServiceUnavailableError,
  TicketValidationError,
} from './ticketErrors';

/**
 * Data-access boundary for tickets and analysts in the browser.
 *
 * The database behind the ResolveDesk API is the only source of truth: this
 * service reads and changes tickets over HTTP and keeps nothing in browser
 * storage. Pages, route loaders and actions call its async functions; the server re-validates every change with the shared
 * workflow rules and saves it atomically, or not at all.
 *
 * Authentication is a server-side session in an HttpOnly cookie: this code
 * never sees or stores the session token, and keeps nothing in localStorage.
 *
 * Errors:
 * - AuthenticationRequiredError  no valid session (signed out or expired): sign in again;
 * - PermissionDeniedError     the user's role does not allow the request;
 * - TicketValidationError     a Create Ticket draft was refused (field errors);
 * - TicketActionError         an analyst action was refused, including because
 *                             the ticket changed after the form was opened;
 * - TicketServiceUnavailableError  the API or database could not be reached,
 *                             or failed; nothing was saved.
 */

export interface RequestOptions {
  /** Cancels the request (for example when the user navigates away). */
  signal?: AbortSignal;
}

export interface TicketServiceOptions {
  /** fetch implementation (tests inject one). Defaults to the global fetch, resolved per request. */
  fetch?: typeof fetch;
  /** Prefix for API paths; '' for the same origin. */
  baseUrl?: string;
  /** Give up on a request after this long. */
  timeoutMs?: number;
}

const ACTION_REJECTIONS: Record<string, ActionRejection> = { rejected: 'rejected', stale: 'stale', not_found: 'not_found' };

export type SignInResult = { ok: true; user: AuthUser } | { ok: false; message: string };

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

export function createTicketService({ fetch: fetchImpl, baseUrl = '', timeoutMs = 15_000 }: TicketServiceOptions = {}) {
  const doFetch: typeof fetch = fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  /**
   * Performs a request; returns the parsed body and status. Throws
   * AuthenticationRequiredError (401) and PermissionDeniedError (403) unless
   * the caller handles those itself, and TicketServiceUnavailableError when
   * the API cannot be reached.
   */
  async function request(
    path: string,
    init: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; signal?: AbortSignal; handleAuthErrors?: boolean } = {},
  ) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers: init.body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal,
        credentials: 'same-origin',
      });
    } catch (error) {
      // A cancellation by the caller (navigation) is not an outage: let it propagate.
      if (init.signal?.aborted) throw error;
      throw new TicketServiceUnavailableError();
    }
    if (!init.handleAuthErrors) {
      if (response.status === 401) throw new AuthenticationRequiredError();
      if (response.status === 403) throw new PermissionDeniedError();
    }
    if (response.status === 204) return { status: 204, ok: true, body: null };
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      if (init.signal?.aborted) throw init.signal.reason;
      throw new TicketServiceUnavailableError();
    }
    return { status: response.status, ok: response.ok, body };
  }

  /** The error body's field messages, if the response carried any. */
  const fieldErrors = (body: unknown): Record<string, string> | null => {
    if (!isObject(body) || !isObject(body.errors)) return null;
    const entries = Object.entries(body.errors).filter(([, message]) => typeof message === 'string');
    return entries.length ? (Object.fromEntries(entries) as Record<string, string>) : null;
  };

  const errorCode = (body: unknown) => (isObject(body) && isObject(body.error) ? String((body as unknown as ApiErrorBody).error.code) : '');

  function expect<T>(body: unknown, key: string, check: (value: unknown) => boolean): T {
    if (!isObject(body) || !check(body[key])) throw new TicketServiceUnavailableError();
    return body[key] as T;
  }

  async function mutate(ticketId: string, endpoint: TicketMutationEndpoint, input: unknown): Promise<Ticket> {
    const { ok, status, body } = await request(mutationPath(ticketId, endpoint), { method: 'POST', body: isObject(input) ? input : {} });
    if (ok) return expect<TicketResponse['ticket']>(body, 'ticket', isObject);
    const errors = fieldErrors(body);
    const reason = ACTION_REJECTIONS[errorCode(body)];
    if (status < 500 && errors && reason) throw new TicketActionError(errors, reason);
    if (status < 500 && status !== 408 && status !== 429) {
      throw new TicketActionError({ form: 'This action could not be completed. Reload the ticket and try again.' });
    }
    throw new TicketServiceUnavailableError();
  }

  async function read<T>(path: string, key: string, check: (value: unknown) => boolean, options: RequestOptions): Promise<T> {
    const { ok, body } = await request(path, { signal: options.signal });
    if (!ok) throw new TicketServiceUnavailableError();
    return expect<T>(body, key, check);
  }

  const errorMessage = (body: unknown) =>
    isObject(body) && isObject(body.error) && typeof body.error.message === 'string' ? body.error.message : null;

  return {
    // -----------------------------------------------------------------------
    // Session
    // -----------------------------------------------------------------------

    /** The signed-in user, or null if there is no valid session. */
    async getSession(options: RequestOptions = {}): Promise<AuthUser | null> {
      const { ok, status, body } = await request(API_ROUTES.session, { signal: options.signal, handleAuthErrors: true });
      if (status === 401) return null;
      if (!ok) throw new TicketServiceUnavailableError();
      return expect<SessionResponse['user']>(body, 'user', (value) => value === null || isObject(value));
    },

    /** Signs in. The server sets the session cookie; the password is sent once and never kept. */
    async signIn(email: string, password: string): Promise<SignInResult> {
      const { ok, status, body } = await request(API_ROUTES.session, {
        method: 'POST',
        body: { email, password },
        handleAuthErrors: true,
      });
      if (ok) return { ok: true, user: expect<AuthUser>(body, 'user', isObject) };
      if (status === 401) return { ok: false, message: AUTH_MESSAGES.invalidCredentials };
      if (status === 429) return { ok: false, message: AUTH_MESSAGES.tooManyAttempts };
      if (status === 400) return { ok: false, message: errorMessage(body) ?? 'Enter your email and password.' };
      throw new TicketServiceUnavailableError();
    },

    /** Ends the session on the server (and clears its cookie). */
    async signOut(): Promise<void> {
      const { ok } = await request(API_ROUTES.session, { method: 'DELETE', handleAuthErrors: true });
      if (!ok) throw new TicketServiceUnavailableError();
    },

    // -----------------------------------------------------------------------
    // Requester: own tickets only
    // -----------------------------------------------------------------------

    listMyTickets: (options: RequestOptions = {}) =>
      read<RequesterTicketsResponse['tickets']>(API_ROUTES.myTickets, 'tickets', Array.isArray, options),

    /** One of the requester's own tickets; null if there is no such ticket. PermissionDeniedError if it is someone else's. */
    async getMyTicket(id: string, options: RequestOptions = {}): Promise<RequesterTicket | null> {
      const { ok, status, body } = await request(myTicketPath(id), { signal: options.signal });
      if (status === 404 || status === 400) return null;
      if (!ok) throw new TicketServiceUnavailableError();
      return expect<RequesterTicketResponse['ticket']>(body, 'ticket', isObject);
    },

    // -----------------------------------------------------------------------
    // Support team
    // -----------------------------------------------------------------------

    /** User accounts, read-only (administrators). */
    listUsers: (options: RequestOptions = {}) => read<UsersResponse['users']>(API_ROUTES.users, 'users', Array.isArray, options),

    listTickets: (options: RequestOptions = {}) =>
      read<TicketsResponse['tickets']>(API_ROUTES.tickets, 'tickets', Array.isArray, options),

    async getTicketById(id: string, options: RequestOptions = {}): Promise<Ticket | null> {
      const { ok, status, body } = await request(ticketPath(id), { signal: options.signal });
      // 404: no such ticket. 400: not a ticket id at all (e.g. /tickets/abc), so also not found.
      if (status === 404 || status === 400) return null;
      if (!ok) throw new TicketServiceUnavailableError();
      return expect<Ticket>(body, 'ticket', isObject);
    },

    listAnalysts: (options: RequestOptions = {}) =>
      read<AnalystsResponse['analysts']>(API_ROUTES.analysts, 'analysts', Array.isArray, options),

    /**
     * Submits a Create Ticket draft. The server validates it, assigns the next
     * incident number and stores the ticket as New and unassigned. For a
     * requester, the server takes the requester's name and role from the account.
     */
    async createTicket(draft: unknown): Promise<Ticket> {
      const { ok, status, body } = await request(API_ROUTES.tickets, { method: 'POST', body: isObject(draft) ? draft : {} });
      if (ok) return expect<Ticket>(body, 'ticket', isObject);
      const errors = fieldErrors(body);
      if (status === 422 && errors) throw new TicketValidationError(errors);
      throw new TicketServiceUnavailableError();
    },

    /** Assigns or reassigns the ticket. Input: `{ analystId, reason?, basedOn }`. */
    assignTicket: (ticketId: string, input: unknown) => mutate(ticketId, 'assignment', input),

    /** Moves the ticket along the lifecycle. Input: `{ status, reason, basedOn }`. */
    updateTicketStatus: (ticketId: string, input: unknown) => mutate(ticketId, 'status', input),

    /** Changes the ticket's priority. Input: `{ priority, reason, basedOn }`. */
    updateTicketPriority: (ticketId: string, input: unknown) => mutate(ticketId, 'priority', input),

    /** Records an investigation / troubleshooting note. Input: `{ title, details, basedOn }`. */
    addInvestigationNote: (ticketId: string, input: unknown) => mutate(ticketId, 'notes', input),

    /**
     * Escalates the ticket to another team; the assigned analyst keeps ownership.
     * Input: `{ destination, reason, notes, reference?, basedOn }`.
     */
    escalateTicket: (ticketId: string, input: unknown) => mutate(ticketId, 'escalations', input),

    /** Returns an escalated ticket to In Progress. Input: `{ escalationId, reason, basedOn }`. */
    resumeInvestigation: (ticketId: string, input: unknown) => mutate(ticketId, 'resume', input),

    /** Resolves an In Progress ticket. Input: `{ rootCause, resolutionSummary, validationPerformed, basedOn }`. */
    resolveTicket: (ticketId: string, input: unknown) => mutate(ticketId, 'resolution', input),

    /** Closes a resolved ticket after review. Input: `{ closureNote, basedOn }`. */
    closeTicket: (ticketId: string, input: unknown) => mutate(ticketId, 'closure', input),
  };
}

export type TicketService = ReturnType<typeof createTicketService>;

/**
 * The application's ticket service: the ResolveDesk API on the same origin.
 * In the static recruiter demo build (and only there), the same interface is
 * served by the in-memory synthetic demo store instead (src/demo).
 */
export const ticketService: TicketService = IS_DEMO ? demoTicketService() : createTicketService();

export const { listTickets, getTicketById, listAnalysts, createTicket } = ticketService;
