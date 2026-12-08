import fastifyStatic from '@fastify/static';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
  type onRequestHookHandler,
} from 'fastify';
import { existsSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { AUTH_MESSAGES, can, type AuthUser, type Permission } from '../src/auth/permissions';
import { API_ROUTES, type ApiErrorBody, type SignInRequest, type TicketMutationEndpoint } from '../src/services/apiContract';
import {
  AuthenticationRequiredError,
  PermissionDeniedError,
  TicketActionError,
  TicketValidationError,
  UNAVAILABLE_MESSAGE,
} from '../src/services/ticketErrors';
import type { AuthService } from './auth/authService';
import { PASSWORD_MAX_LENGTH } from './auth/passwords';
import { isDatabaseUnavailable, type Db } from './db/pool';
import type { TicketCommands } from './ticketCommands';

declare module 'fastify' {
  interface FastifyRequest {
    /** The signed-in user, set by the `authenticate` hook on protected routes. */
    user: AuthUser | null;
  }
}

/**
 * The ResolveDesk HTTP API.
 *
 * Endpoints are specific to each workflow step (assign, change status, add a
 * note, escalate, resolve, close ...). There is deliberately no generic
 * "update ticket" endpoint: every change goes through its workflow rule.
 *
 * Authentication and authorization:
 * - every endpoint except the health check and signing in needs a valid
 *   server-side session, identified by an HttpOnly, SameSite=Strict cookie
 *   (Secure in production) — 401 otherwise;
 * - every protected endpoint names the permission it needs, checked against
 *   the signed-in user's role before the request body is even read — 403
 *   otherwise. The ticket commands check the same permission again;
 * - the browser's claims are never trusted: the user is looked up from the
 *   session on every request, and a requester's identity on a new ticket
 *   comes from their account.
 *
 * Cross-site request forgery: the session cookie is SameSite=Strict, the API
 * accepts JSON only (no form posts), and state-changing requests from other
 * origins (Origin, or Sec-Fetch-Site: cross-site / same-site) are refused.
 *
 * Security baseline:
 * - JSON bodies only (other content types are refused), with a size limit;
 * - input shape checked here, and every value re-validated by the shared
 *   workflow rules in TicketCommands;
 * - parameterized SQL only (see server/db);
 * - error responses never include stack traces or internal details;
 * - CORS is off (same-origin) unless CORS_ORIGINS lists allowed origins, and
 *   state-changing requests from other origins are refused;
 * - conservative security headers on every response.
 *
 * This is a demonstration system with synthetic data; it is not designed or
 * certified for real patient data or production clinical use.
 */

export interface AppOptions {
  commands: TicketCommands;
  auth: AuthService;
  db: Db;
  /** Mark the session cookie Secure (HTTPS only) and use the __Host- prefix. On in production. */
  secureCookies?: boolean;
  corsOrigins?: readonly string[];
  /** Directory of the built frontend to serve, if any (production). */
  clientDir?: string | null;
  logger?: FastifyServerOptions['logger'];
}

/** Request bodies are small JSON objects; the largest legitimate one is a few KB. */
export const BODY_LIMIT_BYTES = 32 * 1024;

const TICKET_ID_PARAM = { type: 'string', pattern: '^[Ii][Nn][Cc]-[0-9]{4,7}$' } as const;

const ticketParams = {
  type: 'object',
  required: ['ticketId'],
  properties: { ticketId: TICKET_ID_PARAM },
} as const;

/** A flat object of strings: the shape of every form the API accepts. */
const formBody = {
  type: 'object',
  maxProperties: 30,
  additionalProperties: { type: 'string', maxLength: 5000 },
} as const;

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const signInBody = {
  type: 'object',
  required: ['email', 'password'],
  additionalProperties: false,
  properties: {
    email: { type: 'string', maxLength: 254 },
    password: { type: 'string', maxLength: PASSWORD_MAX_LENGTH },
  },
} as const;

/** Each workflow endpoint, the command that performs it, and the permission it needs. */
const MUTATIONS: Record<TicketMutationEndpoint, { command: keyof TicketCommands; permission: Permission }> = {
  assignment: { command: 'assignTicket', permission: 'ticket:assign' },
  status: { command: 'updateTicketStatus', permission: 'ticket:change_status' },
  priority: { command: 'updateTicketPriority', permission: 'ticket:change_priority' },
  notes: { command: 'addInvestigationNote', permission: 'ticket:add_note' },
  escalations: { command: 'escalateTicket', permission: 'ticket:escalate' },
  resume: { command: 'resumeInvestigation', permission: 'ticket:resume' },
  resolution: { command: 'resolveTicket', permission: 'ticket:resolve' },
  closure: { command: 'closeTicket', permission: 'ticket:close' },
};

const ACTION_STATUS = { rejected: 422, stale: 409, not_found: 404 } as const;

function sendError(reply: FastifyReply, status: number, code: string, message: string, extra: Partial<ApiErrorBody> = {}) {
  const body: ApiErrorBody = { error: { code, message }, ...extra };
  return reply.code(status).send(body);
}

const isSafeMethod = (method: string) => method === 'GET' || method === 'HEAD' || method === 'OPTIONS';

/** The value of one cookie from the Cookie header, or undefined. */
function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator > 0 && part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return undefined;
}

export function buildApp({
  commands,
  auth,
  db,
  secureCookies = false,
  corsOrigins = [],
  clientDir = null,
  logger = false,
}: AppOptions): FastifyInstance {
  const app = Fastify({
    logger,
    bodyLimit: BODY_LIMIT_BYTES,
    return503OnClosing: true,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, allErrors: false } },
  });
  const allowedOrigins = new Set(corsOrigins);
  app.decorateRequest('user', null);

  // -------------------------------------------------------------------------
  // Session cookie
  // -------------------------------------------------------------------------

  // The __Host- prefix makes browsers refuse the cookie unless it is Secure,
  // host-only and for the whole site, so another subdomain cannot set it.
  const cookieName = secureCookies ? '__Host-resolvedesk_session' : 'resolvedesk_session';
  const cookieAttributes = `Path=/; HttpOnly; SameSite=Strict${secureCookies ? '; Secure' : ''}`;
  const sessionToken = (request: FastifyRequest) => readCookie(request.headers.cookie, cookieName);
  // No Max-Age: the cookie ends with the browser session; the server enforces the session's expiry.
  const setSessionCookie = (reply: FastifyReply, token: string) => reply.header('Set-Cookie', `${cookieName}=${token}; ${cookieAttributes}`);
  const clearSessionCookie = (reply: FastifyReply) => reply.header('Set-Cookie', `${cookieName}=; ${cookieAttributes}; Max-Age=0`);

  /**
   * Route hook: requires a valid session (401) and, if given, a permission
   * (403). Runs before the body is parsed, so nothing from an unauthorized
   * request is processed.
   */
  const authenticate =
    (permission?: Permission): onRequestHookHandler =>
    async (request, reply) => {
      const token = sessionToken(request);
      const user = await auth.authenticate(token);
      if (!user) {
        if (token !== undefined) clearSessionCookie(reply);
        return sendError(reply, 401, 'unauthenticated', AUTH_MESSAGES.unauthenticated);
      }
      request.user = user;
      if (permission && !can(user, permission)) {
        request.log.info({ userId: user.id, permission }, 'permission denied');
        return sendError(reply, 403, 'forbidden', AUTH_MESSAGES.forbidden);
      }
    };

  /** The signed-in user on a route protected by `authenticate`. */
  const userOf = (request: FastifyRequest): AuthUser => {
    if (!request.user) throw new AuthenticationRequiredError();
    return request.user;
  };

  // Only JSON is accepted: refusing text/plain and form encodings also blocks
  // the "simple" cross-site requests browsers send without a CORS preflight.
  app.removeContentTypeParser(['text/plain']);

  // -------------------------------------------------------------------------
  // Headers, CORS and cross-origin protection
  // -------------------------------------------------------------------------

  app.addHook('onRequest', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');

    const origin = request.headers.origin;
    const isApi = request.url.startsWith('/api/');
    if (isApi) reply.header('Cache-Control', 'no-store');
    if (!isApi) return;

    // Browsers label every request with where it came from. A state-changing
    // request from another site is refused even when it carries no Origin.
    const fetchSite = request.headers['sec-fetch-site'];
    const fromOtherSite = fetchSite === 'cross-site' || fetchSite === 'same-site';
    if (!isSafeMethod(request.method) && fromOtherSite && !(origin && allowedOrigins.has(origin))) {
      return sendError(reply, 403, 'origin_not_allowed', 'This origin is not allowed to change ticket data.');
    }
    if (!origin) return;

    const sameOrigin = origin === `${request.protocol}://${request.host}`;
    const allowed = allowedOrigins.has(origin);
    if (allowed) {
      reply.header('Access-Control-Allow-Origin', origin);
      reply.header('Access-Control-Allow-Credentials', 'true');
      reply.header('Vary', 'Origin');
    }
    if (request.method === 'OPTIONS') {
      if (!allowed) return sendError(reply, 403, 'origin_not_allowed', 'This origin is not allowed to use the API.');
      reply.header('Access-Control-Allow-Methods', 'GET, POST, DELETE');
      reply.header('Access-Control-Allow-Credentials', 'true');
      reply.header('Access-Control-Allow-Headers', 'Content-Type');
      reply.header('Access-Control-Max-Age', '600');
      return reply.code(204).send();
    }
    if (!isSafeMethod(request.method) && !sameOrigin && !allowed) {
      return sendError(reply, 403, 'origin_not_allowed', 'This origin is not allowed to change ticket data.');
    }
  });

  // -------------------------------------------------------------------------
  // Errors: safe, consistent JSON; details go to the server log only
  // -------------------------------------------------------------------------

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AuthenticationRequiredError) {
      return sendError(reply, 401, 'unauthenticated', AUTH_MESSAGES.unauthenticated);
    }
    if (error instanceof PermissionDeniedError) {
      request.log.info({ userId: request.user?.id }, 'permission denied');
      return sendError(reply, 403, 'forbidden', AUTH_MESSAGES.forbidden);
    }
    if (error instanceof TicketValidationError) {
      return sendError(reply, 422, 'validation_failed', 'The ticket has missing or invalid fields.', { errors: error.errors });
    }
    if (error instanceof TicketActionError) {
      return sendError(reply, ACTION_STATUS[error.reason], error.reason, error.message, { errors: error.errors });
    }
    if (isDatabaseUnavailable(error)) {
      request.log.error({ err: error }, 'database unavailable');
      return sendError(reply, 503, 'unavailable', UNAVAILABLE_MESSAGE);
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 413) return sendError(reply, 413, 'payload_too_large', 'The request is too large.');
    if (status === 415) return sendError(reply, 415, 'unsupported_media_type', 'Send the request as JSON.');
    if ((error as { validation?: unknown }).validation || (status && status >= 400 && status < 500)) {
      return sendError(reply, 400, 'bad_request', 'The request was not valid.');
    }
    request.log.error({ err: error }, 'request failed');
    return sendError(reply, 500, 'internal_error', 'The server could not complete the request. Nothing was changed.');
  });

  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0];
    if (path === '/api' || path.startsWith('/api/') || !clientDir || !isSafeMethod(request.method)) {
      return sendError(reply, 404, 'not_found', 'Not found.');
    }
    // Client-side routes (/tickets/INC-1001 ...) load the single-page app.
    return sendApp(reply);
  });

  /** The single-page app. Never cached, so Back after signing out does not show a stored page. */
  const sendApp = (reply: FastifyReply) => {
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    return reply.type('text/html').sendFile('index.html');
  };

  // -------------------------------------------------------------------------
  // Health (public)
  // -------------------------------------------------------------------------

  app.get(API_ROUTES.health, async (request, reply) => {
    try {
      await db.query('SELECT 1');
      return { status: 'ok' };
    } catch (error) {
      request.log.error({ err: error }, 'health check failed');
      return sendError(reply, 503, 'unavailable', UNAVAILABLE_MESSAGE);
    }
  });

  // -------------------------------------------------------------------------
  // Session: sign in, current user, sign out
  // -------------------------------------------------------------------------

  app.post<{ Body: SignInRequest }>(API_ROUTES.session, { schema: { body: signInBody } }, async (request, reply) => {
    // A new sign-in always starts a new session (no session fixation); any session this browser had ends.
    await auth.signOut(sessionToken(request));
    const result = await auth.signIn(request.body.email, request.body.password, request.ip);
    if (!result.ok) {
      if (result.reason === 'too_many_attempts') {
        request.log.warn('sign-in attempts rate-limited');
        reply.header('Retry-After', String(result.retryAfterSeconds));
        return sendError(reply, 429, 'too_many_attempts', AUTH_MESSAGES.tooManyAttempts);
      }
      // Neither the email nor the password is logged.
      request.log.info('sign-in failed');
      clearSessionCookie(reply);
      return sendError(reply, 401, 'invalid_credentials', AUTH_MESSAGES.invalidCredentials);
    }
    request.log.info({ userId: result.user.id }, 'signed in');
    setSessionCookie(reply, result.token);
    return { user: result.user };
  });

  // Who is signed in: `{ user }`, or `{ user: null }` when no one is (this
  // question is not itself protected; everything that returns data is).
  app.get(API_ROUTES.session, async (request, reply) => {
    const token = sessionToken(request);
    const user = await auth.authenticate(token);
    if (!user && token !== undefined) clearSessionCookie(reply);
    return { user };
  });

  app.delete(API_ROUTES.session, async (request, reply) => {
    await auth.signOut(sessionToken(request));
    clearSessionCookie(reply);
    return reply.code(204).send();
  });

  // -------------------------------------------------------------------------
  // Read endpoints
  // -------------------------------------------------------------------------

  app.get(API_ROUTES.myTickets, { onRequest: authenticate('ticket:view_own') }, async (request) => ({
    tickets: await commands.listOwnTickets(userOf(request)),
  }));

  app.get<{ Params: { ticketId: string } }>(
    `${API_ROUTES.myTickets}/:ticketId`,
    { onRequest: authenticate('ticket:view_own'), schema: { params: ticketParams } },
    async (request, reply) => {
      const ticket = await commands.getOwnTicket(userOf(request), request.params.ticketId);
      if (!ticket) return sendError(reply, 404, 'not_found', `Ticket ${request.params.ticketId} was not found.`);
      return { ticket };
    },
  );

  app.get(API_ROUTES.analysts, { onRequest: authenticate('ticket:view_all') }, async (request) => ({
    analysts: await commands.listAnalysts(userOf(request)),
  }));

  app.get(API_ROUTES.tickets, { onRequest: authenticate('ticket:view_all') }, async (request) => ({
    tickets: await commands.listTickets(userOf(request)),
  }));

  app.get<{ Params: { ticketId: string } }>(
    `${API_ROUTES.tickets}/:ticketId`,
    { onRequest: authenticate('ticket:view_all'), schema: { params: ticketParams } },
    async (request, reply) => {
      const ticket = await commands.getTicketById(userOf(request), request.params.ticketId);
      if (!ticket) return sendError(reply, 404, 'not_found', `Ticket ${request.params.ticketId} was not found.`);
      return { ticket };
    },
  );

  app.get(API_ROUTES.users, { onRequest: authenticate('user:view') }, async () => ({ users: await auth.listUsers() }));

  // -------------------------------------------------------------------------
  // Write endpoints (one per workflow step)
  // -------------------------------------------------------------------------

  app.post(API_ROUTES.tickets, { onRequest: authenticate('ticket:create'), schema: { body: formBody } }, async (request, reply) => {
    const ticket = await commands.createTicket(userOf(request), request.body);
    return reply.code(201).send({ ticket });
  });

  for (const [endpoint, { command, permission }] of Object.entries(MUTATIONS) as [
    TicketMutationEndpoint,
    (typeof MUTATIONS)[TicketMutationEndpoint],
  ][]) {
    app.post<{ Params: { ticketId: string } }>(
      `${API_ROUTES.tickets}/:ticketId/${endpoint}`,
      { onRequest: authenticate(permission), schema: { params: ticketParams, body: formBody } },
      async (request) => {
        const run = commands[command] as (user: AuthUser, ticketId: string, input: unknown) => Promise<unknown>;
        return { ticket: await run(userOf(request), request.params.ticketId, request.body) };
      },
    );
  }

  // -------------------------------------------------------------------------
  // The built frontend (production)
  // -------------------------------------------------------------------------

  if (clientDir) {
    if (!existsSync(join(clientDir, 'index.html'))) {
      throw new Error(`No built frontend in ${clientDir}. Run "npm run build" first.`);
    }
    app.register(fastifyStatic, {
      root: clientDir,
      index: false,
      wildcard: false,
      setHeaders: (res, filePath) => {
        res.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
        // Hashed build assets never change; the app page is never stored; everything else is revalidated.
        const cache = filePath.includes(`${sep}assets${sep}`)
          ? 'public, max-age=31536000, immutable'
          : basename(filePath) === 'index.html'
            ? 'no-store'
            : 'no-cache';
        res.header('Cache-Control', cache);
      },
    });
    app.get('/', (_request: FastifyRequest, reply: FastifyReply) => sendApp(reply));
  }

  return app;
}
