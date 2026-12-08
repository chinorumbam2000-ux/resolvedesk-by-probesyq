import {
  ESCALATION_DESTINATIONS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type ActivityEvent,
  type Analyst,
  type EscalationDestination,
  type EscalationRecord,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
} from '../types/ticket';
import {
  assignmentEvent,
  closedEvent,
  escalatedEvent,
  escalationReturnEvent,
  noteAddedEvent,
  priorityChangeEvent,
  resolutionDocumentedEvent,
  resolvedEvent,
  statusChangeEvent,
  validationCompletedEvent,
} from './ticketEvents';
import { containsPatientIdentifier, PATIENT_IDENTIFIER_MESSAGE } from './ticketIntake';

/**
 * Ticket workflow rules: the single authority on which status transitions
 * exist, which analyst actions a ticket allows, and how each action changes a
 * ticket. The seed builder, the ticket service and the UI all use these rules;
 * the UI to decide what to offer, the service to enforce them again.
 *
 * Every action is a pure function: it returns a new ticket (never mutating its
 * input) with the change and its audit event applied, or field errors and no
 * change at all.
 */

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/**
 * The workflow that performs a transition. Only `status` transitions are
 * chosen directly by an analyst (Change Status). The others happen as part of
 * a documented workflow: escalation (and return from it), resolution with
 * root cause and validation, and closure review.
 */
export type TransitionWorkflow = 'status' | 'escalation' | 'resolution' | 'closure';

/** Every allowed status transition. Anything not listed is not allowed. */
export const STATUS_LIFECYCLE: Record<TicketStatus, Partial<Record<TicketStatus, TransitionWorkflow>>> = {
  New: { Open: 'status' },
  Open: { 'In Progress': 'status', Pending: 'status', Escalated: 'escalation' },
  'In Progress': { Open: 'status', Pending: 'status', Escalated: 'escalation', Resolved: 'resolution' },
  Pending: { Open: 'status', 'In Progress': 'status', Escalated: 'escalation' },
  Escalated: { 'In Progress': 'escalation' },
  Resolved: { Closed: 'closure' },
  Closed: {},
};

/** "an Open ticket", "a Pending ticket": the status with its article. */
export function statusWithArticle(status: string): string {
  return `${/^[AEIOU]/.test(status) ? 'an' : 'a'} ${status}`;
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export function transitionWorkflow(from: TicketStatus, to: TicketStatus): TransitionWorkflow | null {
  return STATUS_LIFECYCLE[from][to] ?? null;
}

/** What each status means, shown when an analyst chooses a new status. */
export const STATUS_DESCRIPTIONS: Partial<Record<TicketStatus, string>> = {
  Open: 'Acknowledged and owned by an analyst; investigation not yet started.',
  'In Progress': 'Actively being investigated or worked on.',
  Pending: 'Waiting on the requester, another team or a vendor before work can continue.',
};

// ---------------------------------------------------------------------------
// Escalation
// ---------------------------------------------------------------------------

/**
 * When each escalation destination is the right call. Escalation brings in
 * another team's expertise; the assigned analyst keeps ownership of the ticket.
 */
export const ESCALATION_GUIDANCE: Record<EscalationDestination, string> = {
  'Senior Application Analyst':
    'Complex application build or configuration questions beyond the assigned analyst’s experience or access.',
  'Interface Team':
    'HL7 messages failing, queued or mis-mapped between systems after the application data is confirmed correct.',
  'Infrastructure Team': 'Servers, network, endpoints, printers or services unavailable outside the application.',
  'Security Team': 'Unexpected access or authorization behavior outside normal application role configuration.',
  'Vendor Support': 'A reproducible application defect or vendor-managed setting that cannot be corrected locally.',
  'Database Team': 'Behavior pointing to the database layer, such as locking, performance or data integrity, that needs a DBA.',
};

/** Escalation needs an owner: an analyst stays responsible while another team helps. */
export const ESCALATION_REQUIRES_ASSIGNMENT = true;

/** The escalation awaiting a response, or null when the ticket is not currently escalated. */
export function activeEscalation(ticket: Ticket): EscalationRecord | null {
  return ticket.status === 'Escalated' ? (ticket.escalations.at(-1) ?? null) : null;
}

// ---------------------------------------------------------------------------
// Action availability
// ---------------------------------------------------------------------------

export interface ActionAvailability {
  /** Explains why the ticket cannot be changed at all, or null if it can. */
  readOnlyMessage: string | null;
  assign: boolean;
  changePriority: boolean;
  addNote: boolean;
  /** Statuses the analyst may choose directly (empty when not available). */
  statusOptions: TicketStatus[];
  /** Why Change Status is unavailable on an otherwise editable ticket. */
  statusUnavailableReason: string | null;
  /** Whether the ticket may be escalated now. */
  escalate: boolean;
  /** Why Escalate Ticket is unavailable on an otherwise editable ticket. */
  escalateUnavailableReason: string | null;
  /** Whether the ticket is escalated and may return to active investigation. */
  resume: boolean;
  /** Whether the ticket may be resolved now (In Progress and assigned). */
  resolve: boolean;
  /** Why Resolve Ticket is not available (used to explain a rejected request). */
  resolveUnavailableReason: string | null;
  /** Whether the ticket is resolved and may be closed after review. */
  close: boolean;
}

const UNASSIGNED_REASON = 'Assign the ticket before changing its status or escalating it.';

/** Shown for a Resolved ticket: only the closure review remains. */
export const RESOLVED_MESSAGE = 'Resolved — awaiting closure review. Only closure is available.';
export const CLOSED_MESSAGE = 'This ticket is closed and is read-only.';

export function getActionAvailability(ticket: Ticket): ActionAvailability {
  const readOnlyMessage =
    ticket.status === 'Closed' ? CLOSED_MESSAGE : ticket.status === 'Resolved' ? RESOLVED_MESSAGE : null;
  if (readOnlyMessage) {
    return {
      readOnlyMessage,
      assign: false,
      changePriority: false,
      addNote: false,
      statusOptions: [],
      statusUnavailableReason: null,
      escalate: false,
      escalateUnavailableReason: null,
      resume: false,
      resolve: false,
      resolveUnavailableReason:
        ticket.status === 'Resolved' ? 'This ticket is already resolved and is awaiting closure review.' : CLOSED_MESSAGE,
      close: ticket.status === 'Resolved' && transitionWorkflow('Resolved', 'Closed') === 'closure',
    };
  }

  const assigned = ticket.assignedAnalystId !== null;
  const escalation = activeEscalation(ticket);
  const statusOptions = TICKET_STATUSES.filter((to) => transitionWorkflow(ticket.status, to) === 'status');
  const statusUnavailableReason =
    ticket.status === 'Escalated'
      ? 'Status stays Escalated while the escalation is open. Resume investigation to return it to In Progress.'
      : !assigned
        ? UNASSIGNED_REASON
        : null;
  const escalateUnavailableReason =
    ticket.status === 'Escalated'
      ? `This ticket is already escalated${escalation ? ` to ${escalation.destination}` : ''}. Resume investigation before escalating it again.`
      : ESCALATION_REQUIRES_ASSIGNMENT && !assigned
        ? UNASSIGNED_REASON
        : transitionWorkflow(ticket.status, 'Escalated') !== 'escalation'
          ? `${capitalize(statusWithArticle(ticket.status))} ticket cannot be escalated.`
          : null;

  // Resolution needs an owner, and only follows active investigation (In Progress).
  const resolveUnavailableReason =
    ticket.status === 'Escalated'
      ? 'Resume investigation before resolving: an escalated ticket must return to In Progress first.'
      : !assigned
        ? 'Assign the ticket and move it to In Progress before resolving it.'
        : transitionWorkflow(ticket.status, 'Resolved') !== 'resolution'
          ? `${capitalize(statusWithArticle(ticket.status))} ticket cannot be resolved. Move it to In Progress first.`
          : null;

  return {
    readOnlyMessage: null,
    assign: true,
    changePriority: true,
    addNote: true,
    statusOptions: statusUnavailableReason ? [] : statusOptions,
    statusUnavailableReason,
    escalate: escalateUnavailableReason === null,
    escalateUnavailableReason,
    resume: escalation !== null && assigned && transitionWorkflow('Escalated', 'In Progress') === 'escalation',
    resolve: resolveUnavailableReason === null,
    resolveUnavailableReason,
    close: false,
  };
}

// ---------------------------------------------------------------------------
// Inputs, limits and results
// ---------------------------------------------------------------------------

export const ACTION_LIMITS = {
  reason: { min: 10, max: 500 },
  assignmentNote: { min: 0, max: 300 },
  noteTitle: { min: 5, max: 100 },
  noteDetails: { min: 15, max: 2000 },
  escalationReason: { min: 10, max: 500 },
  escalationNotes: { min: 20, max: 2000 },
  externalReference: { min: 0, max: 100 },
  rootCause: { min: 10, max: 1000 },
  resolutionSummary: { min: 20, max: 2000 },
  validationPerformed: { min: 20, max: 2000 },
  closureNote: { min: 10, max: 500 },
} as const;

/** Case numbers and ticket ids: letters and digits, with spaces and - _ . / # : between them. */
const EXTERNAL_REFERENCE_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9 ._/#:-]*[A-Za-z0-9])?$/;

export type ActionField =
  | 'analystId'
  | 'status'
  | 'priority'
  | 'destination'
  | 'reason'
  | 'title'
  | 'details'
  | 'notes'
  | 'reference'
  | 'rootCause'
  | 'resolutionSummary'
  | 'validationPerformed'
  | 'closureNote'
  | 'form';
export type ActionErrors = Partial<Record<ActionField, string>>;
export type ActionResult = { ok: true; ticket: Ticket } | { ok: false; errors: ActionErrors };

/**
 * Who performs an action, as recorded in the audit history: the signed-in
 * user's support-team profile for analysts, or the account itself for an
 * administrator without one.
 */
export interface Actor {
  id: string;
  name: string;
  /** Shown with the name, e.g. "Senior Application Analyst" or "Support Administrator". */
  role: string;
}

export interface ActionContext {
  /** The signed-in user performing the action. */
  actor: Actor;
  analysts: readonly Analyst[];
  now: Date;
}

const asRecord = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
const text = (raw: Record<string, unknown>, key: string) => (typeof raw[key] === 'string' ? raw[key].trim() : '');

function checkText(
  value: string,
  limits: { min: number; max: number },
  describe: string,
  missing: string | null,
): string | undefined {
  if (!value) return missing ?? undefined;
  if (value.length < limits.min) return `${describe} must be at least ${limits.min} characters.`;
  if (value.length > limits.max) return `${describe} must be ${limits.max} characters or fewer.`;
  if (containsPatientIdentifier(value)) return PATIENT_IDENTIFIER_MESSAGE;
  return undefined;
}

const fail = (errors: ActionErrors): ActionResult => ({ ok: false, errors });

function compact(errors: ActionErrors): ActionErrors | null {
  const entries = Object.entries(errors).filter(([, message]) => message);
  return entries.length ? (Object.fromEntries(entries) as ActionErrors) : null;
}

/**
 * Time of a new action. Uses the current time, but never earlier than the
 * ticket's latest event, so the audit history always reads in order even if
 * the device clock is behind the recorded history.
 */
function actionTimestamp(ticket: Ticket, now: Date): string {
  const latest = Math.max(...ticket.activityTimeline.map((e) => Date.parse(e.timestamp)));
  return new Date(Math.max(now.getTime(), latest)).toISOString();
}

/** Next sequential id for a ticket's events (`E`), notes (`N`) or escalations (`X`), never reusing one. */
function nextChildId(ticketId: string, kind: 'E' | 'N' | 'X', existing: readonly { id: string }[]): string {
  const pattern = new RegExp(`^${ticketId}-${kind}(\\d+)$`);
  const highest = existing.reduce((max, item) => Math.max(max, Number(pattern.exec(item.id)?.[1] ?? 0)), 0);
  return `${ticketId}-${kind}${String(highest + 1).padStart(2, '0')}`;
}

/** Returns a copy of the ticket with the event appended and `updatedAt` advanced. */
function withEvent(ticket: Ticket, event: Omit<ActivityEvent, 'id'>, changes: Partial<Ticket> = {}): Ticket {
  const recorded: ActivityEvent = { id: nextChildId(ticket.id, 'E', ticket.activityTimeline), ...event };
  return {
    ...ticket,
    ...changes,
    updatedAt: recorded.timestamp,
    activityTimeline: [...ticket.activityTimeline, recorded],
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function assignTicket(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  if (!getActionAvailability(ticket).assign) return fail({ form: getActionAvailability(ticket).readOnlyMessage! });
  const input = asRecord(raw);
  const analystId = text(input, 'analystId');
  const reason = text(input, 'reason');

  const analyst = ctx.analysts.find((a) => a.id === analystId);
  const errors = compact({
    analystId: !analyst
      ? 'Select an analyst from the support team.'
      : analyst.id === ticket.assignedAnalystId
        ? `This ticket is already assigned to ${analyst.name}. Choose a different analyst.`
        : undefined,
    reason: checkText(reason, ACTION_LIMITS.assignmentNote, 'Assignment note', null),
  });
  if (errors) return fail(errors);

  const previous = ctx.analysts.find((a) => a.id === ticket.assignedAnalystId)?.name ?? null;
  const at = actionTimestamp(ticket, ctx.now);
  return {
    ok: true,
    ticket: withEvent(ticket, assignmentEvent(at, ctx.actor.name, previous, analyst!, reason || null), {
      assignedAnalystId: analyst!.id,
    }),
  };
}

export function changeTicketStatus(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (availability.readOnlyMessage) return fail({ form: availability.readOnlyMessage });
  if (availability.statusUnavailableReason) return fail({ form: availability.statusUnavailableReason });

  const input = asRecord(raw);
  const status = text(input, 'status');
  const reason = text(input, 'reason');
  const valid = (availability.statusOptions as readonly string[]).includes(status);

  const errors = compact({
    status: valid
      ? undefined
      : status === ticket.status
        ? `The ticket is already ${status}. Choose a different status.`
        : (TICKET_STATUSES as readonly string[]).includes(status)
          ? `${capitalize(statusWithArticle(ticket.status))} ticket cannot be moved to ${status} with Change Status.`
          : 'Select the new status.',
    reason: checkText(reason, ACTION_LIMITS.reason, 'Reason', 'Explain why the status is changing.'),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  const to = status as TicketStatus;
  return { ok: true, ticket: withEvent(ticket, statusChangeEvent(at, ctx.actor.name, ticket.status, to, reason), { status: to }) };
}

export function changeTicketPriority(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (!availability.changePriority) return fail({ form: availability.readOnlyMessage! });

  const input = asRecord(raw);
  const priority = text(input, 'priority');
  const reason = text(input, 'reason');

  const errors = compact({
    priority: !(TICKET_PRIORITIES as readonly string[]).includes(priority)
      ? 'Select the new priority.'
      : priority === ticket.priority
        ? `The ticket is already ${priority} priority. Choose a different priority.`
        : undefined,
    reason: checkText(reason, ACTION_LIMITS.reason, 'Reason', 'Explain why the priority is changing.'),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  const to = priority as TicketPriority;
  return {
    ok: true,
    ticket: withEvent(ticket, priorityChangeEvent(at, ctx.actor.name, ticket.priority, to, reason), { priority: to }),
  };
}

export function addInvestigationNote(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (!availability.addNote) return fail({ form: availability.readOnlyMessage! });

  const input = asRecord(raw);
  const title = text(input, 'title');
  const details = text(input, 'details');

  const errors = compact({
    title: checkText(title, ACTION_LIMITS.noteTitle, 'Note title', 'Enter a short title for what was checked or done.'),
    details: checkText(details, ACTION_LIMITS.noteDetails, 'Details', 'Describe what was checked, observed or tested.'),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  const note = {
    id: nextChildId(ticket.id, 'N', ticket.troubleshootingNotes),
    createdAt: at,
    author: ctx.actor.name,
    title,
    detail: details,
  };
  return {
    ok: true,
    ticket: withEvent(ticket, noteAddedEvent(at, ctx.actor.name, title), {
      troubleshootingNotes: [...ticket.troubleshootingNotes, note],
    }),
  };
}

/**
 * Escalates the ticket to another team. Input:
 * `{ destination, reason, notes, reference? }`. The status becomes Escalated,
 * the escalation is appended to the ticket's history, and the assigned analyst
 * is unchanged: they continue to own the ticket.
 */
export function escalateTicket(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (!availability.escalate) {
    return fail({ form: availability.readOnlyMessage ?? availability.escalateUnavailableReason! });
  }

  const input = asRecord(raw);
  const destination = text(input, 'destination');
  const reason = text(input, 'reason');
  const notes = text(input, 'notes');
  const reference = text(input, 'reference');

  const errors = compact({
    destination: (ESCALATION_DESTINATIONS as readonly string[]).includes(destination)
      ? undefined
      : 'Select where the ticket is being escalated.',
    reason: checkText(reason, ACTION_LIMITS.escalationReason, 'Reason', 'Explain why escalation is needed.'),
    notes: checkText(
      notes,
      ACTION_LIMITS.escalationNotes,
      'Escalation notes',
      'Summarize what has been checked, what remains unresolved and what help is needed.',
    ),
    reference: !reference
      ? undefined
      : reference.length > ACTION_LIMITS.externalReference.max
        ? `Reference must be ${ACTION_LIMITS.externalReference.max} characters or fewer.`
        : !EXTERNAL_REFERENCE_PATTERN.test(reference)
          ? 'Enter the reference as issued, using letters, numbers, spaces and - _ . / # : only.'
          : containsPatientIdentifier(reference)
            ? PATIENT_IDENTIFIER_MESSAGE
            : undefined,
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  const record: EscalationRecord = {
    id: nextChildId(ticket.id, 'X', ticket.escalations),
    destination: destination as EscalationDestination,
    reason,
    notes,
    escalatedAt: at,
    escalatedBy: ctx.actor.name,
    externalReference: reference || null,
  };
  const recorded = withEvent(ticket, escalatedEvent(at, ctx.actor.name, record.destination, reason, record.externalReference), {
    escalations: [...ticket.escalations, record],
  });
  return {
    ok: true,
    ticket: withEvent(recorded, statusChangeEvent(at, ctx.actor.name, ticket.status, 'Escalated'), { status: 'Escalated' }),
  };
}

/**
 * Returns an escalated ticket to active investigation (Escalated → In
 * Progress). Input: `{ escalationId, reason }`, where `escalationId` is the
 * escalation the analyst is responding to: if the ticket has since been
 * escalated elsewhere (for example from another tab), nothing is changed.
 * The escalation itself stays in the history, unchanged.
 */
export function resumeInvestigation(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (availability.readOnlyMessage) return fail({ form: availability.readOnlyMessage });
  const escalation = activeEscalation(ticket);
  if (!availability.resume || !escalation) {
    return fail({ form: `This ticket is ${ticket.status}, not escalated, so there is no escalation to return from.` });
  }

  const input = asRecord(raw);
  const escalationId = text(input, 'escalationId');
  const reason = text(input, 'reason');

  const errors = compact({
    form:
      escalationId === escalation.id
        ? undefined
        : `This ticket's escalation changed after this form was opened. It is now escalated to ${escalation.destination}; review that escalation before resuming.`,
    reason: checkText(reason, ACTION_LIMITS.reason, 'Reason', 'Explain why investigation is resuming.'),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  return {
    ok: true,
    ticket: withEvent(ticket, escalationReturnEvent(at, ctx.actor.name, escalation.destination, reason), {
      status: 'In Progress',
    }),
  };
}

// ---------------------------------------------------------------------------
// Resolution and closure
// ---------------------------------------------------------------------------

/** The last recorded event: what a resolve or close form was based on. */
export const latestEventId = (ticket: Ticket): string => ticket.activityTimeline.at(-1)!.id;

/**
 * Rejects a form that was filled in against an older state of the ticket (for
 * example after a note, priority change or escalation was recorded by another
 * analyst or in another tab). The analyst reviews the latest activity first.
 * Resolution and closure check this themselves; the ticket API applies the
 * same check to every other action (optimistic concurrency).
 */
export function staleFormError(ticket: Ticket, basedOn: string): string | undefined {
  if (basedOn === latestEventId(ticket)) return undefined;
  const latest = ticket.activityTimeline.at(-1)!;
  return `This ticket changed after this form was opened (latest activity: ${latest.message}). Review the latest activity, then submit again.`;
}

/**
 * What good validation looks like for common issue types: guidance shown to
 * the analyst, never filled in for them.
 */
export const VALIDATION_GUIDANCE = {
  laboratory: {
    label: 'a laboratory result issue',
    checks: ['The result remains Final in the LIS', 'The result message processed successfully', 'The result displays correctly in the receiving EHR'],
  },
  access: {
    label: 'an access issue',
    checks: ['The user can sign in', 'The expected application role is available', 'No inappropriate access was granted'],
  },
  orders: {
    label: 'an order-entry issue',
    checks: ['The order can be placed', 'Required fields behave correctly', 'The order reaches the expected downstream system'],
  },
  configuration: {
    label: 'a configuration issue',
    checks: ['The corrected configuration appears as expected', 'The affected workflow behaves correctly', 'No unintended impact is observed'],
  },
  interface: {
    label: 'an interface issue',
    checks: ['The queue clears', 'Messages receive the expected acknowledgement', 'The downstream application receives the transaction'],
  },
  general: {
    label: 'this issue',
    checks: ['The reported workflow now behaves correctly', 'Affected users confirm the fix', 'No unintended impact is observed'],
  },
} as const;
export type ValidationGuidanceKind = keyof typeof VALIDATION_GUIDANCE;

/** The validation guidance that best fits the ticket's category and application. */
export function validationGuidanceFor(ticket: Ticket): (typeof VALIDATION_GUIDANCE)[ValidationGuidanceKind] {
  const kind: ValidationGuidanceKind =
    ticket.category === 'Interface / HL7' || ticket.application === 'Interface Engine'
      ? 'interface'
      : ticket.category === 'Access / Security' || ticket.application === 'User Access'
        ? 'access'
        : ticket.category === 'Configuration'
          ? 'configuration'
          : ticket.category === 'LIS' || ticket.application === 'LIS' || ticket.application === 'Laboratory Results'
            ? 'laboratory'
            : ticket.application === 'Orders'
              ? 'orders'
              : 'general';
  return VALIDATION_GUIDANCE[kind];
}

/**
 * Resolves the ticket: In Progress → Resolved. Input:
 * `{ rootCause, resolutionSummary, validationPerformed, basedOn }`, where
 * `basedOn` is the latest event id the analyst saw. All three documentation
 * fields are required: a ticket is not resolved because a change was made,
 * but because the cause, the corrective action and its validation are
 * recorded. The assigned analyst is unchanged; the resolver is recorded
 * separately.
 */
export function resolveTicket(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (!availability.resolve) return fail({ form: availability.resolveUnavailableReason! });

  const input = asRecord(raw);
  const rootCause = text(input, 'rootCause');
  const resolutionSummary = text(input, 'resolutionSummary');
  const validationPerformed = text(input, 'validationPerformed');

  const errors = compact({
    form: staleFormError(ticket, text(input, 'basedOn')),
    rootCause: checkText(rootCause, ACTION_LIMITS.rootCause, 'Root cause', 'Describe the confirmed cause of the issue.'),
    resolutionSummary: checkText(
      resolutionSummary,
      ACTION_LIMITS.resolutionSummary,
      'Resolution summary',
      'Describe the corrective action that was performed.',
    ),
    validationPerformed: checkText(
      validationPerformed,
      ACTION_LIMITS.validationPerformed,
      'Validation',
      'Describe how correct system behavior was verified. A ticket cannot be resolved without validation.',
    ),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  const actor = ctx.actor.name;
  const owner = ctx.analysts.find((a) => a.id === ticket.assignedAnalystId)?.name ?? null;
  const validated = withEvent(ticket, validationCompletedEvent(at, actor));
  const documented = withEvent(validated, resolutionDocumentedEvent(at, actor));
  return {
    ok: true,
    ticket: withEvent(documented, resolvedEvent(at, actor, owner), {
      status: 'Resolved',
      rootCause,
      resolutionSummary,
      validationPerformed,
      resolvedAt: at,
      resolvedBy: actor,
    }),
  };
}

/**
 * Closes a resolved ticket after review: Resolved → Closed. Input:
 * `{ closureNote, basedOn }`. Root cause, resolution and validation are
 * already recorded and are not re-entered. A closed ticket is read-only.
 */
export function closeTicket(ticket: Ticket, raw: unknown, ctx: ActionContext): ActionResult {
  const availability = getActionAvailability(ticket);
  if (!availability.close) {
    return fail({
      form: ticket.status === 'Closed' ? CLOSED_MESSAGE : `Only a resolved ticket can be closed. This ticket is ${ticket.status}.`,
    });
  }

  const input = asRecord(raw);
  const closureNote = text(input, 'closureNote');
  const errors = compact({
    form: staleFormError(ticket, text(input, 'basedOn')),
    closureNote: checkText(closureNote, ACTION_LIMITS.closureNote, 'Closure note', 'Summarize the closure review.'),
  });
  if (errors) return fail(errors);

  const at = actionTimestamp(ticket, ctx.now);
  return {
    ok: true,
    ticket: withEvent(ticket, closedEvent(at, ctx.actor.name, closureNote), {
      status: 'Closed',
      closedAt: at,
      closedBy: ctx.actor.name,
      closureNote,
    }),
  };
}
