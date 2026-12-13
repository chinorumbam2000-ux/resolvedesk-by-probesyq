import type { AuthUser } from '../auth/permissions';
import type { Analyst, Ticket } from '../types/ticket';
import type { DraftErrors } from '../utils/ticketIntake';
import type { RequesterTicket } from '../utils/requesterView';
import type { ActionErrors } from '../utils/ticketWorkflow';

/**
 * The ResolveDesk HTTP API contract, shared by the server (server/app.ts) and
 * the browser's ticket service.
 *
 *   GET    /api/health                                database reachable? (public)
 *   POST   /api/session                               sign in: { email, password } (public)
 *   GET    /api/session                               the signed-in user, or null
 *   DELETE /api/session                               sign out
 *
 *   GET  /api/my/tickets                              the requester's own tickets       ticket:view_own
 *   GET  /api/my/tickets/:ticketId                    one of them (requester view)      ticket:view_own
 *   GET  /api/analysts                                the support team                  ticket:view_all
 *   GET  /api/tickets                                 every ticket                      ticket:view_all
 *   GET  /api/tickets/:ticketId                       one ticket (full record)          ticket:view_all
 *   GET  /api/users                                   user accounts (read-only)         user:view
 *   POST /api/tickets                                 create a ticket                   ticket:create
 *   POST /api/tickets/:ticketId/assignment            assign or reassign                ticket:assign
 *   POST /api/tickets/:ticketId/status                change status                     ticket:change_status
 *   POST /api/tickets/:ticketId/priority              change priority                   ticket:change_priority
 *   POST /api/tickets/:ticketId/notes                 add an investigation note         ticket:add_note
 *   POST /api/tickets/:ticketId/escalations           escalate                          ticket:escalate
 *   POST /api/tickets/:ticketId/resume                resume after escalation           ticket:resume
 *   POST /api/tickets/:ticketId/resolution            resolve                           ticket:resolve
 *   POST /api/tickets/:ticketId/closure               close after review                ticket:close
 *
 * Everything except /api/health and signing in needs a session (an HttpOnly
 * cookie set at sign-in) and the permission shown (src/auth/permissions.ts).
 *
 * Every ticket change carries `basedOn`: the id of the latest activity event
 * the analyst saw. A change made against an older state is refused (409).
 *
 * Status codes: 200/201/204 success; 401 not signed in (or the session
 * ended); 403 the user's role does not allow it; 404 unknown ticket; 409 the
 * ticket changed (stale form); 422 the workflow rules refused the change; 429
 * too many sign-in attempts; 400 malformed request; 413 too large; 503 the
 * database is unavailable; 500 other failures.
 * Error bodies are `ApiErrorBody`.
 */

export const API_ROUTES = {
  health: '/api/health',
  session: '/api/session',
  analysts: '/api/analysts',
  tickets: '/api/tickets',
  myTickets: '/api/my/tickets',
  users: '/api/users',
} as const;

/** The per-workflow write endpoints under /api/tickets/:ticketId/. */
export const TICKET_MUTATION_ENDPOINTS = [
  'assignment',
  'status',
  'priority',
  'notes',
  'escalations',
  'resume',
  'resolution',
  'closure',
] as const;
export type TicketMutationEndpoint = (typeof TICKET_MUTATION_ENDPOINTS)[number];

export const ticketPath = (ticketId: string) => `${API_ROUTES.tickets}/${encodeURIComponent(ticketId)}`;
export const myTicketPath = (ticketId: string) => `${API_ROUTES.myTickets}/${encodeURIComponent(ticketId)}`;
export const mutationPath = (ticketId: string, endpoint: TicketMutationEndpoint) => `${ticketPath(ticketId)}/${endpoint}`;

export interface ApiErrorBody {
  error: { code: string; message: string };
  /** Field-level messages for a refused ticket draft or analyst action. */
  errors?: DraftErrors | ActionErrors;
}

export interface TicketsResponse {
  tickets: Ticket[];
}
export interface TicketResponse {
  ticket: Ticket;
}
export interface AnalystsResponse {
  analysts: Analyst[];
}
export interface SessionResponse {
  user: AuthUser | null;
}
export interface SignInRequest {
  email: string;
  password: string;
}
/** Sign-in field lengths: the API's request schema enforces them; the forms use them as input limits. */
export const SIGN_IN_LIMITS = { email: 254, password: 256 } as const;
export interface RequesterTicketsResponse {
  tickets: RequesterTicket[];
}
export interface RequesterTicketResponse {
  ticket: RequesterTicket;
}

/** A user account as the administrator's read-only list shows it. Never includes credentials. */
export interface UserSummary extends AuthUser {
  active: boolean;
  createdAt: string;
}
export interface UsersResponse {
  users: UserSummary[];
}
