import { AUTH_MESSAGES } from '../auth/permissions';
import type { DraftErrors } from '../utils/ticketIntake';
import type { ActionErrors } from '../utils/ticketWorkflow';

/**
 * Errors shared by the ticket API (which raises them) and the browser's
 * ticket service (which rebuilds them from API responses), so pages and
 * route actions handle a rejected change the same way wherever it came from.
 */

/** Shown wherever ticket data cannot be loaded. */
export const UNAVAILABLE_MESSAGE = 'Ticket data is temporarily unavailable. Please try again.';
/** Shown when a change could not be saved because the service was unreachable. */
export const NOT_SAVED_MESSAGE = 'Your change was not saved because ticket data is temporarily unavailable. Please try again.';

/** A submitted ticket draft was rejected; `errors` explains why, by field. */
export class TicketValidationError extends Error {
  readonly errors: DraftErrors;

  constructor(errors: DraftErrors) {
    super('The ticket has missing or invalid fields.');
    this.errors = errors;
    this.name = 'TicketValidationError';
  }
}

/**
 * Why an analyst action was refused:
 * - `rejected`  the input or the ticket's current state does not allow it;
 * - `stale`     the ticket changed after the form was opened;
 * - `not_found` there is no such ticket.
 */
export type ActionRejection = 'rejected' | 'stale' | 'not_found';

/** An analyst action was refused and nothing was saved; `errors` explains why, by field (or `form`). */
export class TicketActionError extends Error {
  readonly errors: ActionErrors;
  readonly reason: ActionRejection;

  constructor(errors: ActionErrors, reason: ActionRejection = 'rejected') {
    super(Object.values(errors).join(' '));
    this.errors = errors;
    this.reason = reason;
    this.name = 'TicketActionError';
  }
}

/** Ticket data could not be reached (network, API or database unavailable). Nothing was saved. */
export class TicketServiceUnavailableError extends Error {
  constructor(message = UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = 'TicketServiceUnavailableError';
  }
}

/** The request needs a signed-in user, and there is no valid session (never signed in, signed out, or expired). */
export class AuthenticationRequiredError extends Error {
  constructor(message = AUTH_MESSAGES.unauthenticated) {
    super(message);
    this.name = 'AuthenticationRequiredError';
  }
}

/** The signed-in user's role does not allow the operation. Nothing was changed. */
export class PermissionDeniedError extends Error {
  constructor(message = AUTH_MESSAGES.forbidden) {
    super(message);
    this.name = 'PermissionDeniedError';
  }
}
