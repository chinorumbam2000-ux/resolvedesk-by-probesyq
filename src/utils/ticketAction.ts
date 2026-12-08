import { TicketActionError } from '../services/ticketErrors';
import type { Analyst, Ticket } from '../types/ticket';
import { isLaterStateOf } from './ticketHistory';
import { parseTicketRecord } from './ticketSchema';
import { latestEventId, staleFormError, type ActionContext, type ActionResult } from './ticketWorkflow';

/**
 * Applying an analyst action to a ticket's current state: the step every
 * store of tickets performs the same way. The ResolveDesk API runs it inside
 * a database transaction (server/ticketCommands.ts); the static recruiter
 * demo runs it against its in-memory synthetic store (src/demo).
 */

export const MISSING_BASIS_MESSAGE = 'This form did not say which version of the ticket it was based on. Reload the ticket and try again.';

/** How the audit history names an administrator who has no support-team profile. */
export const ADMIN_ACTOR_ROLE = 'Support Administrator';

/** A change produced an invalid ticket state (a bug, never a user error); nothing is saved. */
export class InvalidChangeError extends Error {
  constructor(id: string) {
    super(`Refusing to save an invalid state for ticket ${id}.`);
    this.name = 'InvalidChangeError';
  }
}

/** One of the shared workflow rules in ticketWorkflow.ts. */
export type TicketAction = (ticket: Ticket, input: unknown, ctx: ActionContext) => ActionResult;

/** A valid record survives a JSON round trip and the shared schema checks unchanged. */
export const isValidRecord = (ticket: Ticket, analysts: readonly Analyst[]) =>
  parseTicketRecord(JSON.parse(JSON.stringify(ticket)), analysts) !== null;

/**
 * Applies the workflow rule to the ticket's current state, never trusting the
 * caller, and returns the changed ticket to save.
 *
 * Throws TicketActionError if the rule refuses the change, if the form did
 * not say which state it was based on (`basedOn`, the latest event id the
 * analyst saw), or if it was based on an older state; InvalidChangeError if
 * the result is not a valid later state of the same ticket.
 */
export function applyTicketAction(ticket: Ticket, input: unknown, action: TicketAction, ctx: ActionContext): Ticket {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const basedOn = typeof raw.basedOn === 'string' ? raw.basedOn.trim() : '';
  const stale = basedOn !== '' && basedOn !== latestEventId(ticket);

  // The workflow rule decides first, so its specific messages ("already
  // Pending", "closed and is read-only") explain a change that has already
  // happened; a change still allowed is refused if it was made against an
  // older state of the ticket.
  const result = action(ticket, input, ctx);
  if (!result.ok) throw new TicketActionError(result.errors, stale ? 'stale' : 'rejected');
  if (!basedOn) throw new TicketActionError({ form: MISSING_BASIS_MESSAGE });
  if (stale) throw new TicketActionError({ form: staleFormError(ticket, basedOn)! }, 'stale');

  if (!isValidRecord(result.ticket, ctx.analysts) || !isLaterStateOf(ticket, result.ticket)) {
    throw new InvalidChangeError(ticket.id);
  }
  return result.ticket;
}
