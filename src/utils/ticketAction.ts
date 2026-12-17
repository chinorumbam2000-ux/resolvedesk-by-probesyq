import { can, type AuthUser, type Permission } from '../auth/permissions';
import { PermissionDeniedError, TicketActionError, TicketValidationError } from '../services/ticketErrors';
import type { Analyst, Ticket } from '../types/ticket';
import { isLaterStateOf } from './ticketHistory';
import { accountRequesterFields, validateTicketDraft, type NewTicketInput } from './ticketIntake';
import { parseTicketRecord } from './ticketSchema';
import {
  addInvestigationNote,
  assignTicket,
  changeTicketPriority,
  changeTicketStatus,
  closeTicket,
  escalateTicket,
  latestEventId,
  resolveTicket,
  resumeInvestigation,
  staleFormError,
  type ActionContext,
  type ActionResult,
  type Actor,
} from './ticketWorkflow';

/**
 * The ticket commands' shared domain behaviour: applying an analyst action to
 * a ticket's current state, resolving who acts, and preparing a new ticket.
 * Every store of tickets performs these the same way; only persistence differs. The ResolveDesk API runs it inside
 * a database transaction (server/ticketCommands.ts); the static recruiter
 * demo runs it against its in-memory synthetic store (src/demo).
 */

export const MISSING_BASIS_MESSAGE = 'This form did not say which version of the ticket it was based on. Reload the ticket and try again.';

/** How the audit history names an administrator who has no support-team profile. */
export const ADMIN_ACTOR_ROLE = 'Support Administrator';

/** The deployment is inconsistent (a bug or a bad seed, never a user error), for example an account linked to a missing support-team profile. */
export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

/** A change produced an invalid ticket state (a bug, never a user error); nothing is saved. */
export class InvalidChangeError extends Error {
  constructor(id: string) {
    super(`Refusing to save an invalid state for ticket ${id}.`);
    this.name = 'InvalidChangeError';
  }
}

/** One of the shared workflow rules in ticketWorkflow.ts. */
export type TicketAction = (ticket: Ticket, input: unknown, ctx: ActionContext) => ActionResult;

/**
 * Every analyst action: the workflow rule that decides it and the permission
 * it needs. This is the one definition. The API routes check the permission
 * before reading a request (server/app.ts), the server commands check it again
 * and apply the rule inside a transaction (server/ticketCommands.ts), and the
 * recruiter demo applies the same pair to its in-memory store (src/demo).
 */
export const TICKET_ACTIONS = {
  /** Input: `{ analystId, reason?, basedOn }`. */
  assignTicket: { rule: assignTicket, permission: 'ticket:assign' },
  /** Input: `{ status, reason, basedOn }`. */
  updateTicketStatus: { rule: changeTicketStatus, permission: 'ticket:change_status' },
  /** Input: `{ priority, reason, basedOn }`. */
  updateTicketPriority: { rule: changeTicketPriority, permission: 'ticket:change_priority' },
  /** Input: `{ title, details, basedOn }`. */
  addInvestigationNote: { rule: addInvestigationNote, permission: 'ticket:add_note' },
  /** Input: `{ destination, reason, notes, reference?, basedOn }`. Record, event and status change together. */
  escalateTicket: { rule: escalateTicket, permission: 'ticket:escalate' },
  /** Input: `{ escalationId, reason, basedOn }`. */
  resumeInvestigation: { rule: resumeInvestigation, permission: 'ticket:resume' },
  /** Input: `{ rootCause, resolutionSummary, validationPerformed, basedOn }`. */
  resolveTicket: { rule: resolveTicket, permission: 'ticket:resolve' },
  /** Input: `{ closureNote, basedOn }`. */
  closeTicket: { rule: closeTicket, permission: 'ticket:close' },
} as const satisfies Record<string, { rule: TicketAction; permission: Permission }>;

export type TicketActionName = keyof typeof TICKET_ACTIONS;

/** Builds one operation per analyst action from its rule and permission (each ticket store supplies how to perform it). */
export function mapTicketActions<Operation>(
  perform: (permission: Permission, rule: TicketAction, name: TicketActionName) => Operation,
): Record<TicketActionName, Operation> {
  const entries = Object.entries(TICKET_ACTIONS) as [TicketActionName, { rule: TicketAction; permission: Permission }][];
  return Object.fromEntries(entries.map(([name, { rule, permission }]) => [name, perform(permission, rule, name)])) as Record<
    TicketActionName,
    Operation
  >;
}

/**
 * Who the audit history records for a signed-in user: their support-team
 * profile, or, for an administrator without one, the administrator account.
 * A requester never acts on a ticket's workflow.
 */
export function resolveActor(user: AuthUser, analysts: readonly Analyst[]): Actor {
  if (user.analystId) {
    const profile = analysts.find((a) => a.id === user.analystId);
    if (!profile) throw new ConfigurationError(`The support-team profile ${user.analystId} for account ${user.id} does not exist.`);
    return profile;
  }
  if (user.role === 'admin') return { id: user.id, name: user.displayName, role: ADMIN_ACTOR_ROLE };
  throw new PermissionDeniedError();
}

/**
 * A submitted Create Ticket draft, validated (never trusting the caller). A
 * requester always submits as themself: the requester name and role come
 * from their account, whatever the form says. Support staff may enter a
 * ticket on behalf of the named requester (`onBehalf`). Throws
 * TicketValidationError with the field errors.
 */
export function prepareTicketSubmission(user: AuthUser, draft: unknown): { input: NewTicketInput; onBehalf: boolean } {
  const onBehalf = can(user, 'ticket:create_on_behalf');
  const fields = draft && typeof draft === 'object' && !Array.isArray(draft) ? (draft as Record<string, unknown>) : {};
  const submitted = onBehalf ? fields : { ...fields, ...accountRequesterFields(user.displayName, user.jobTitle) };
  const validated = validateTicketDraft(submitted);
  if (!validated.ok) throw new TicketValidationError(validated.errors);
  return { input: validated.input, onBehalf };
}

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
