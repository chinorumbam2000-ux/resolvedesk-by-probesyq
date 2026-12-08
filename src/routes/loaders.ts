import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router';
import { AUTH_MESSAGES, can, homePathFor, type AuthUser } from '../auth/permissions';
import { loadSession, notifySessionEnded, requireUser, safeNextPath, withSession } from '../auth/session';
import { NOT_SAVED_MESSAGE } from '../services/ticketErrors';
import { AuthenticationRequiredError, PermissionDeniedError, TicketActionError, ticketService } from '../services/ticketService';
import type { Analyst, Ticket } from '../types/ticket';
import { countActiveByAnalyst } from '../utils/ticketMetrics';
import type { RequesterTicket } from '../utils/requesterView';
import type { ActionErrors, Actor } from '../utils/ticketWorkflow';

/**
 * Loaders read from the ticket API for the signed-in user.
 *
 * - No session: the user is sent to the sign-in page, and back afterwards.
 * - The session ends while browsing (API answers 401): the same, with an
 *   explanation on the sign-in page.
 * - The user's role does not allow the page: PermissionDeniedError, shown by
 *   the route's error boundary ("You do not have permission ...").
 * - The API cannot be reached: TicketServiceUnavailableError, shown as
 *   "Ticket data is temporarily unavailable" with a way to try again.
 *
 * These checks decide what the browser shows; the API enforces the same
 * permissions on every request regardless.
 */

/** The application shell: who is signed in. */
export async function rootLoader({ request }: LoaderFunctionArgs) {
  return { user: await requireUser(request) };
}

/** The sign-in page; someone already signed in goes straight on. */
export async function signInLoader({ request }: LoaderFunctionArgs) {
  const user = await loadSession().catch(() => null);
  if (user) throw redirect(safeNextPath(new URL(request.url).searchParams.get('next')) ?? homePathFor(user));
  return null;
}

async function requirePermission(request: Request, check: (user: AuthUser) => boolean): Promise<AuthUser> {
  const user = await requireUser(request);
  if (!check(user)) throw new PermissionDeniedError();
  return user;
}

async function loadTicketsWithAnalysts(request: Request) {
  const { signal } = request;
  return withSession(request, async () => {
    const [tickets, analysts] = await Promise.all([ticketService.listTickets({ signal }), ticketService.listAnalysts({ signal })]);
    return { tickets, analysts };
  });
}

/** The support dashboard. Requesters have their own home: My Tickets. */
export async function dashboardLoader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  if (!can(user, 'ticket:view_all')) throw redirect(homePathFor(user));
  return loadTicketsWithAnalysts(request);
}

/** The full ticket queue (support staff only). */
export async function ticketsLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, (user) => can(user, 'ticket:view_all'));
  return loadTicketsWithAnalysts(request);
}

/** A requester's own tickets. Support staff use the full queue. */
export async function myTicketsLoader({ request }: LoaderFunctionArgs) {
  const user = await requireUser(request);
  if (!can(user, 'ticket:view_own')) throw redirect('/tickets');
  return withSession(request, async () => ({ tickets: await ticketService.listMyTickets({ signal: request.signal }) }));
}

/** Create Ticket: requesters submit as themselves; support staff may enter a ticket for someone else. */
export async function createTicketLoader({ request }: LoaderFunctionArgs) {
  const user = await requirePermission(request, (u) => can(u, 'ticket:create'));
  return { user, onBehalf: can(user, 'ticket:create_on_behalf') };
}

/** User accounts, read-only (administrators). */
export async function usersLoader({ request }: LoaderFunctionArgs) {
  await requirePermission(request, (user) => can(user, 'user:view'));
  return withSession(request, async () => {
    const [users, analysts] = await Promise.all([
      ticketService.listUsers({ signal: request.signal }),
      ticketService.listAnalysts({ signal: request.signal }),
    ]);
    return { users, analysts };
  });
}

/**
 * The ticket queue filters and sorts client-side, so search/filter/sort changes
 * (URL query only) don't need to re-fetch. Form submissions and path changes still do.
 */
export function shouldRevalidateTicketQueue({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.pathname !== nextUrl.pathname) return defaultShouldRevalidate;
  return false;
}

/** Who the support workspace shows as acting: the user's support-team profile, or the administrator account. */
export function actorFor(user: AuthUser, analysts: readonly Analyst[]): Actor {
  return analysts.find((a) => a.id === user.analystId) ?? { id: user.id, name: user.displayName, role: user.jobTitle };
}

export type TicketDetailData =
  | {
      view: 'support';
      ticket: Ticket | null;
      analysts: Analyst[];
      ticketId: string;
      user: AuthUser;
      actor: Actor;
      /** Active tickets per analyst, to inform assignment. */
      workload: Record<string, number>;
    }
  | { view: 'requester'; ticket: RequesterTicket | null; ticketId: string; user: AuthUser };

/**
 * One ticket. Support staff get the full record and workspace; a requester
 * gets the requester view of their own ticket only (anyone else's is refused
 * by the API with 403, shown as a permission message).
 */
export async function ticketDetailLoader({ params, request }: LoaderFunctionArgs): Promise<TicketDetailData> {
  const user = await requireUser(request);
  const { signal } = request;
  const ticketId = params.ticketId ?? '';
  return withSession(request, async () => {
    if (!can(user, 'ticket:view_all')) {
      return { view: 'requester', ticket: ticketId ? await ticketService.getMyTicket(ticketId, { signal }) : null, ticketId, user };
    }
    const [ticket, analysts, tickets] = await Promise.all([
      ticketId ? ticketService.getTicketById(ticketId, { signal }) : Promise.resolve(null),
      ticketService.listAnalysts({ signal }),
      ticketService.listTickets({ signal }),
    ]);
    return { view: 'support', ticket, analysts, ticketId, user, actor: actorFor(user, analysts), workload: countActiveByAnalyst(tickets) };
  });
}

// ---------------------------------------------------------------------------
// Analyst actions on the ticket detail page
// ---------------------------------------------------------------------------

export const TICKET_ACTION_INTENTS = ['assign', 'status', 'priority', 'note', 'escalate', 'resume', 'resolve', 'close'] as const;
export type TicketActionIntent = (typeof TICKET_ACTION_INTENTS)[number];

const runAction: Record<TicketActionIntent, (ticketId: string, input: unknown) => Promise<Ticket>> = {
  assign: ticketService.assignTicket,
  status: ticketService.updateTicketStatus,
  priority: ticketService.updateTicketPriority,
  note: ticketService.addInvestigationNote,
  escalate: ticketService.escalateTicket,
  resume: ticketService.resumeInvestigation,
  resolve: ticketService.resolveTicket,
  close: ticketService.closeTicket,
};

export type TicketActionResponse =
  | { ok: true; intent: TicketActionIntent; ticket: Ticket }
  | {
      ok: false;
      errors: ActionErrors;
      /** True when the API could not be reached: nothing was saved and the page keeps its state. */
      unavailable?: boolean;
      /** True when the session had ended: nothing was saved; the user signs in again in place. */
      unauthenticated?: boolean;
    };

/** Shown in a form whose change could not be saved because the session had ended. */
export const SESSION_ENDED_FORM_MESSAGE =
  'Your session has ended, so this change was not saved. Sign in again to continue; your entries are still here.';

/**
 * Receives `{ intent, input }` as JSON and hands it to the ticket service,
 * which sends it to the API to be validated and saved. After it returns, the
 * router reloads the page's data, so the detail page shows the saved change,
 * or, if the action was refused because the ticket changed, its latest state.
 */
export async function ticketDetailAction({ request, params }: ActionFunctionArgs): Promise<TicketActionResponse> {
  const body: unknown = await request.json().catch(() => null);
  const { intent, input } = (body && typeof body === 'object' ? body : {}) as { intent?: unknown; input?: unknown };
  if (!params.ticketId || !TICKET_ACTION_INTENTS.includes(intent as TicketActionIntent)) {
    return { ok: false, errors: { form: 'This action is not available.' } };
  }
  try {
    const ticket = await runAction[intent as TicketActionIntent](params.ticketId, input);
    return { ok: true, intent: intent as TicketActionIntent, ticket };
  } catch (error) {
    if (error instanceof TicketActionError) return { ok: false, errors: error.errors };
    if (error instanceof PermissionDeniedError) return { ok: false, errors: { form: AUTH_MESSAGES.forbidden } };
    if (error instanceof AuthenticationRequiredError) {
      notifySessionEnded();
      return { ok: false, errors: { form: SESSION_ENDED_FORM_MESSAGE }, unauthenticated: true };
    }
    return { ok: false, errors: { form: NOT_SAVED_MESSAGE }, unavailable: true };
  }
}

/**
 * After an action that could not reach the API, or that found the session
 * had ended, don't reload the ticket page (that would fail too, replacing the
 * page): the open dialog keeps the analyst's entries and explains that
 * nothing was saved.
 */
export function shouldRevalidateTicketDetail({ actionResult, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const result = actionResult as TicketActionResponse | undefined;
  if (result && !result.ok && (result.unavailable || result.unauthenticated)) return false;
  return defaultShouldRevalidate;
}
