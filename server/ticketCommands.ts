import { can, type AuthUser, type Permission } from '../src/auth/permissions';
import { PermissionDeniedError, TicketActionError, TicketValidationError } from '../src/services/ticketErrors';
import type { Analyst, Ticket } from '../src/types/ticket';
import { toRequesterTicket, type RequesterTicket } from '../src/utils/requesterView';
import { ADMIN_ACTOR_ROLE, applyTicketAction, InvalidChangeError, isValidRecord, type TicketAction } from '../src/utils/ticketAction';
import { accountRequesterFields, createNewTicket, validateTicketDraft } from '../src/utils/ticketIntake';
import {
  addInvestigationNote,
  assignTicket,
  changeTicketPriority,
  changeTicketStatus,
  closeTicket,
  escalateTicket,
  resolveTicket,
  resumeInvestigation,
  type Actor,
} from '../src/utils/ticketWorkflow';
import { isConcurrencyConflict, withTransaction, type Db, type Queryable } from './db/pool';
import * as repo from './db/ticketRepository';

/**
 * The server's ticket operations: the only code that changes stored tickets.
 *
 * Every operation is performed by a signed-in user and checks that user's
 * permission first (the API checks it too, before reading the request): the
 * role model in src/auth/permissions.ts is enforced here, not in the browser.
 *
 * Each analyst action runs in one database transaction:
 *   1. read the ticket's current state and version;
 *   2-4. applyTicketAction (src/utils/ticketAction.ts): apply the shared
 *      workflow rule (the same function the browser uses to check the form),
 *      never trusting the client; reject the change if the form was based on
 *      an older state of the ticket (`basedOn`, the latest event id the
 *      analyst saw); confirm the result is valid and only appends to the history;
 *   5. update the ticket only if its version is unchanged, append the new
 *      notes / escalations / events (recording the signed-in account), and commit.
 * Any failure rolls the whole change back.
 */

export const STALE_SAVE_MESSAGE =
  'This ticket changed while your change was being saved. Review the latest activity, then submit again.';
export { InvalidChangeError, MISSING_BASIS_MESSAGE } from '../src/utils/ticketAction';

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

export interface TicketCommandOptions {
  db: Db;
  now?: () => Date;
  log?: { warn: (message: string) => void };
  /** Test hook: runs inside the transaction after the change is written, before COMMIT. */
  afterWrite?: (client: Queryable, ticket: Ticket) => Promise<void>;
}

/** Throws PermissionDeniedError unless the user's role grants the permission. */
export function assertCan(user: AuthUser | null | undefined, permission: Permission): asserts user is AuthUser {
  if (!can(user, permission)) throw new PermissionDeniedError();
}

export function createTicketCommands({ db, now = () => new Date(), log = console, afterWrite }: TicketCommandOptions) {
  /** Who the audit history records for this user: their support-team profile, or the administrator account itself. */
  const resolveActor = (user: AuthUser, analysts: readonly Analyst[]): Actor => {
    if (user.analystId) {
      const profile = analysts.find((a) => a.id === user.analystId);
      if (!profile) throw new ConfigurationError(`The support-team profile ${user.analystId} for account ${user.id} does not exist.`);
      return profile;
    }
    if (user.role === 'admin') return { id: user.id, name: user.displayName, role: ADMIN_ACTOR_ROLE };
    throw new PermissionDeniedError();
  };

  const onInvalid = (id: string) => log.warn(`ResolveDesk: stored ticket ${id} failed validation and was left out.`);

  const perform = (permission: Permission, action: TicketAction) => async (user: AuthUser, ticketId: string, input: unknown): Promise<Ticket> => {
    assertCan(user, permission);
    try {
      return await withTransaction(db, async (client) => {
        const analysts = await repo.listAnalysts(client);
        const actor = resolveActor(user, analysts);
        const stored = await repo.findTicket(client, ticketId, analysts);
        if (!stored) throw new TicketActionError({ form: `Ticket ${ticketId} was not found.` }, 'not_found');
        const changed = applyTicketAction(stored.ticket, input, action, { actor, analysts, now: now() });
        await repo.saveTicketChange(client, stored, changed, analysts, { userId: user.id, role: user.role });
        await afterWrite?.(client, changed);
        return changed;
      });
    } catch (error) {
      if (error instanceof repo.ConcurrentUpdateError || isConcurrencyConflict(error)) {
        throw new TicketActionError({ form: STALE_SAVE_MESSAGE }, 'stale');
      }
      throw error;
    }
  };

  return {
    /** The support team (analysts and administrators). */
    async listAnalysts(user: AuthUser): Promise<Analyst[]> {
      assertCan(user, 'ticket:view_all');
      return repo.listAnalysts(db);
    },

    /** Every ticket: the support queue (analysts and administrators). */
    async listTickets(user: AuthUser): Promise<Ticket[]> {
      assertCan(user, 'ticket:view_all');
      const analysts = await repo.listAnalysts(db);
      return (await repo.listTickets(db, analysts, { onInvalid })).map((s) => s.ticket);
    },

    /** One full ticket record (analysts and administrators), or null if there is none. */
    async getTicketById(user: AuthUser, id: string): Promise<Ticket | null> {
      assertCan(user, 'ticket:view_all');
      const analysts = await repo.listAnalysts(db);
      return (await repo.findTicket(db, id, analysts))?.ticket ?? null;
    },

    /** The tickets the signed-in requester submitted, as the requester view. */
    async listOwnTickets(user: AuthUser): Promise<RequesterTicket[]> {
      assertCan(user, 'ticket:view_own');
      const analysts = await repo.listAnalysts(db);
      return (await repo.listTicketsByRequester(db, user.id, analysts, { onInvalid })).map((s) => toRequesterTicket(s.ticket, analysts));
    },

    /**
     * One of the signed-in requester's own tickets, as the requester view.
     * Null if there is no such ticket; PermissionDeniedError if someone else submitted it.
     */
    async getOwnTicket(user: AuthUser, id: string): Promise<RequesterTicket | null> {
      assertCan(user, 'ticket:view_own');
      const analysts = await repo.listAnalysts(db);
      const stored = await repo.findTicket(db, id, analysts);
      if (!stored) return null;
      if (stored.requesterUserId !== user.id) throw new PermissionDeniedError();
      return toRequesterTicket(stored.ticket, analysts);
    },

    /**
     * Validates a submitted draft (never trusting the caller), reserves the
     * next incident number, and stores the ticket as New and unassigned.
     *
     * A requester always submits as themself: the requester name and role
     * come from their account, whatever the form says, and the ticket is
     * linked to their account. Support staff may enter a ticket on behalf of
     * the named requester; the history records who entered it.
     */
    async createTicket(user: AuthUser, draft: unknown): Promise<Ticket> {
      assertCan(user, 'ticket:create');
      const onBehalf = can(user, 'ticket:create_on_behalf');
      const fields = draft && typeof draft === 'object' && !Array.isArray(draft) ? (draft as Record<string, unknown>) : {};
      // A requester cannot submit as someone else: name and role come from the account.
      const submitted = onBehalf ? fields : { ...fields, ...accountRequesterFields(user.displayName, user.jobTitle) };
      const validated = validateTicketDraft(submitted);
      if (!validated.ok) throw new TicketValidationError(validated.errors);

      return withTransaction(db, async (client) => {
        const analysts = await repo.listAnalysts(client);
        const ticket = createNewTicket(validated.input, await repo.nextTicketNumber(client), now());
        if (!isValidRecord(ticket, analysts)) throw new InvalidChangeError(ticket.id);
        await repo.insertTickets(client, [ticket], analysts, {
          requesterUserId: () => (onBehalf ? null : user.id),
          recordedBy: { userId: user.id, role: user.role },
        });
        await afterWrite?.(client, ticket);
        return ticket;
      });
    },

    /** Input: `{ analystId, reason?, basedOn }`. */
    assignTicket: perform('ticket:assign', assignTicket),
    /** Input: `{ status, reason, basedOn }`. */
    updateTicketStatus: perform('ticket:change_status', changeTicketStatus),
    /** Input: `{ priority, reason, basedOn }`. */
    updateTicketPriority: perform('ticket:change_priority', changeTicketPriority),
    /** Input: `{ title, details, basedOn }`. */
    addInvestigationNote: perform('ticket:add_note', addInvestigationNote),
    /** Input: `{ destination, reason, notes, reference?, basedOn }`. Atomic: record, event and status change together. */
    escalateTicket: perform('ticket:escalate', escalateTicket),
    /** Input: `{ escalationId, reason, basedOn }`. */
    resumeInvestigation: perform('ticket:resume', resumeInvestigation),
    /** Input: `{ rootCause, resolutionSummary, validationPerformed, basedOn }`. Atomic. */
    resolveTicket: perform('ticket:resolve', resolveTicket),
    /** Input: `{ closureNote, basedOn }`. Atomic. */
    closeTicket: perform('ticket:close', closeTicket),
  };
}

export type TicketCommands = ReturnType<typeof createTicketCommands>;
