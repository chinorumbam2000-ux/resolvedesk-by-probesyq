import {
  ACTIVITY_EVENT_TYPES,
  APPLICATIONS,
  DEPARTMENTS,
  ESCALATION_DESTINATIONS,
  IMPACT_SCOPES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type ActivityEvent,
  type Analyst,
  type EscalationRecord,
  type Ticket,
  type TicketImpact,
  type TroubleshootingNote,
} from '../types/ticket';

/**
 * Runtime validation for ticket records that come from outside the app's own
 * code: every ticket the API reads from the database is checked with this
 * before it is shown or changed. Stored data is never
 * trusted: each record is rebuilt field by field from validated values, so
 * unexpected properties are dropped and a malformed record is rejected whole.
 */

class InvalidRecord extends Error {}

type Obj = Record<string, unknown>;

const fail = (path: string): never => {
  throw new InvalidRecord(path);
};

function obj(value: unknown, path: string): Obj {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Obj) : fail(path);
}

const MAX_TEXT = 5000;

function str(o: Obj, key: string, path: string): string {
  const value = o[key];
  return typeof value === 'string' && value.trim() !== '' && value.length <= MAX_TEXT ? value : fail(`${path}.${key}`);
}

function strOrNull(o: Obj, key: string, path: string): string | null {
  return o[key] === null ? null : str(o, key, path);
}

function oneOf<T extends string>(o: Obj, key: string, list: readonly T[], path: string): T {
  const value = o[key];
  return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : fail(`${path}.${key}`);
}

// Full ISO 8601 date-time with seconds and an explicit offset (Z or ±hh:mm).
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function timestamp(o: Obj, key: string, path: string): string {
  const value = str(o, key, path);
  return ISO_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value)) ? value : fail(`${path}.${key}`);
}

function timestampOrNull(o: Obj, key: string, path: string): string | null {
  return o[key] === null ? null : timestamp(o, key, path);
}

function list<T>(o: Obj, key: string, path: string, parse: (item: unknown, path: string) => T): T[] {
  const value = o[key];
  if (!Array.isArray(value)) fail(`${path}.${key}`);
  return (value as unknown[]).map((item, i) => parse(item, `${path}.${key}[${i}]`));
}

function parseImpact(value: unknown, path: string): TicketImpact {
  const o = obj(value, path);
  if (typeof o.patientCareImpact !== 'boolean') fail(`${path}.patientCareImpact`);
  return {
    scope: oneOf(o, 'scope', IMPACT_SCOPES, path),
    patientCareImpact: o.patientCareImpact as boolean,
    description: str(o, 'description', path),
    workaround: strOrNull(o, 'workaround', path),
  };
}

function parseNote(value: unknown, path: string): TroubleshootingNote {
  const o = obj(value, path);
  return {
    id: str(o, 'id', path),
    createdAt: timestamp(o, 'createdAt', path),
    author: str(o, 'author', path),
    title: str(o, 'title', path),
    detail: str(o, 'detail', path),
  };
}

function parseEscalation(value: unknown, path: string): EscalationRecord {
  const o = obj(value, path);
  return {
    id: str(o, 'id', path),
    destination: oneOf(o, 'destination', ESCALATION_DESTINATIONS, path),
    reason: str(o, 'reason', path),
    notes: str(o, 'notes', path),
    escalatedAt: timestamp(o, 'escalatedAt', path),
    escalatedBy: str(o, 'escalatedBy', path),
    externalReference: strOrNull(o, 'externalReference', path),
  };
}

function parseEvent(value: unknown, path: string): ActivityEvent {
  const o = obj(value, path);
  let change: ActivityEvent['change'] = null;
  if (o.change !== null) {
    const c = obj(o.change, `${path}.change`);
    change = { from: strOrNull(c, 'from', `${path}.change`), to: str(c, 'to', `${path}.change`) };
  }
  return {
    id: str(o, 'id', path),
    timestamp: timestamp(o, 'timestamp', path),
    type: oneOf(o, 'type', ACTIVITY_EVENT_TYPES, path),
    actor: str(o, 'actor', path),
    message: str(o, 'message', path),
    change,
  };
}

const TICKET_ID = /^INC-\d{4,7}$/;

const unique = (ids: string[]) => new Set(ids).size === ids.length;
const lastChange = (events: ActivityEvent[], types: readonly ActivityEvent['type'][]) =>
  events.filter((e) => types.includes(e.type) && e.change).at(-1)?.change?.to;

/**
 * Consistency rules every ticket satisfies, whatever its stage: the record's
 * current state must agree with its own audit history.
 */
function checkInvariants(ticket: Ticket, assignedAnalystName: string | null): void {
  const path = ticket.id;
  const timeline = ticket.activityTimeline;
  const times = timeline.map((e) => Date.parse(e.timestamp));

  // History starts at creation, reads in order, and ends at the last update.
  if (timeline[0]?.type !== 'created') fail(`${path}.activityTimeline`);
  if (times[0] !== Date.parse(ticket.createdAt)) fail(`${path}.createdAt`);
  if (times.some((t, i) => i > 0 && t < times[i - 1])) fail(`${path}.activityTimeline (order)`);
  if (times.at(-1) !== Date.parse(ticket.updatedAt)) fail(`${path}.updatedAt`);

  // No duplicated records.
  if (!unique(timeline.map((e) => e.id))) fail(`${path}.activityTimeline (duplicate id)`);
  if (!unique(ticket.troubleshootingNotes.map((n) => n.id))) fail(`${path}.troubleshootingNotes (duplicate id)`);
  if (!unique(ticket.escalations.map((x) => x.id))) fail(`${path}.escalations (duplicate id)`);

  // Every note and escalation is recorded in the history.
  if (timeline.filter((e) => e.type === 'note_added').length !== ticket.troubleshootingNotes.length) {
    fail(`${path}.troubleshootingNotes`);
  }
  const escalatedEvents = timeline.filter((e) => e.type === 'escalated');
  if (escalatedEvents.length !== ticket.escalations.length) fail(`${path}.escalations`);

  // Escalations are kept oldest first, each matching its own audit event, and
  // the ticket only ever entered Escalated through one of them.
  ticket.escalations.forEach((escalation, i) => {
    const event = escalatedEvents[i];
    if (Date.parse(escalation.escalatedAt) !== Date.parse(event.timestamp) || escalation.escalatedBy !== event.actor) {
      fail(`${path}.escalations[${i}]`);
    }
  });
  const enteredEscalated = timeline.filter((e) => e.type === 'status_changed' && e.change?.to === 'Escalated').length;
  if (enteredEscalated !== ticket.escalations.length) fail(`${path}.escalations (status history)`);

  // Current status, priority and assignment match the latest recorded change.
  if (lastChange(timeline, ['created', 'status_changed', 'resolved', 'closed']) !== ticket.status) fail(`${path}.status`);
  const priority = lastChange(timeline, ['priority_changed']);
  if (priority !== undefined && priority !== ticket.priority) fail(`${path}.priority`);
  if ((lastChange(timeline, ['assigned']) ?? null) !== assignedAnalystName) fail(`${path}.assignedAnalystId`);
  if (ticket.status !== 'New' && ticket.assignedAnalystId === null) fail(`${path}.assignedAnalystId (unassigned)`);

  checkOutcome(ticket, path);
}

/**
 * Resolution and closure: documented exactly when the status says so, each
 * backed by its own audit events, and nothing recorded after them.
 * A Resolved ticket has its root cause, corrective action and validation; a
 * Closed ticket was resolved first and has its closure review.
 */
function checkOutcome(ticket: Ticket, path: string): void {
  const timeline = ticket.activityTimeline;
  const ofType = (type: ActivityEvent['type']) => timeline.filter((e) => e.type === type);
  const at = (iso: string | null) => (iso === null ? NaN : Date.parse(iso));
  const resolved = ticket.status === 'Resolved' || ticket.status === 'Closed';
  const closed = ticket.status === 'Closed';

  const resolution = [ticket.rootCause, ticket.resolutionSummary, ticket.validationPerformed, ticket.resolvedAt, ticket.resolvedBy];
  if (resolution.some((value) => (value !== null) !== resolved)) fail(`${path}.resolution`);
  const [validation, documented, resolvedEvent] = [ofType('validation_completed'), ofType('resolution_added'), ofType('resolved')];
  if ([validation, documented, resolvedEvent].some((events) => events.length !== (resolved ? 1 : 0))) fail(`${path}.resolution (history)`);

  const closure = [ticket.closedAt, ticket.closedBy, ticket.closureNote];
  if (closure.some((value) => (value !== null) !== closed)) fail(`${path}.closure`);
  const closedEvent = ofType('closed');
  if (closedEvent.length !== (closed ? 1 : 0)) fail(`${path}.closure (history)`);

  if (!resolved) return;
  const event = resolvedEvent[0];
  const resolvedAt = at(ticket.resolvedAt);
  if (Date.parse(event.timestamp) !== resolvedAt || event.actor !== ticket.resolvedBy || event.change?.from !== 'In Progress') {
    fail(`${path}.resolvedAt (history)`);
  }
  // Validation and documentation come before (or with) the resolution, never after it.
  if (Date.parse(validation[0].timestamp) > resolvedAt || Date.parse(documented[0].timestamp) > resolvedAt) {
    fail(`${path}.validationPerformed (history)`);
  }
  // A resolved ticket is locked: the only later event is its closure.
  const after = timeline.slice(timeline.indexOf(event) + 1);
  if (after.length !== (closed ? 1 : 0) || (closed && after[0] !== closedEvent[0])) fail(`${path}.activityTimeline (after resolution)`);

  if (!closed) return;
  const closing = closedEvent[0];
  if (Date.parse(closing.timestamp) !== at(ticket.closedAt) || closing.actor !== ticket.closedBy) fail(`${path}.closedAt (history)`);
  if (at(ticket.closedAt) < resolvedAt) fail(`${path}.closedAt (before resolution)`);
}

/**
 * Returns a clean copy of a valid ticket record, or null if any field is
 * missing, mistyped, outside the controlled vocabulary, or inconsistent.
 */
export function parseTicketRecord(value: unknown, analysts: readonly Analyst[]): Ticket | null {
  try {
    const o = obj(value, 'ticket');
    const id = str(o, 'id', 'ticket');
    if (!TICKET_ID.test(id)) fail('ticket.id');
    const path = id;

    const assignedAnalystId = strOrNull(o, 'assignedAnalystId', path);
    const assignedAnalyst = analysts.find((a) => a.id === assignedAnalystId);
    if (assignedAnalystId !== null && !assignedAnalyst) fail(`${path}.assignedAnalystId`);

    const ticket: Ticket = {
      id,
      title: str(o, 'title', path),
      description: str(o, 'description', path),
      requester: str(o, 'requester', path),
      requesterRole: str(o, 'requesterRole', path),
      department: oneOf(o, 'department', DEPARTMENTS, path),
      application: oneOf(o, 'application', APPLICATIONS, path),
      module: strOrNull(o, 'module', path),
      category: oneOf(o, 'category', TICKET_CATEGORIES, path),
      priority: oneOf(o, 'priority', TICKET_PRIORITIES, path),
      status: oneOf(o, 'status', TICKET_STATUSES, path),
      impact: parseImpact(o.impact, `${path}.impact`),
      assignedAnalystId,
      createdAt: timestamp(o, 'createdAt', path),
      updatedAt: timestamp(o, 'updatedAt', path),
      troubleshootingNotes: list(o, 'troubleshootingNotes', path, parseNote),
      rootCause: strOrNull(o, 'rootCause', path),
      escalations: list(o, 'escalations', path, parseEscalation),
      resolutionSummary: strOrNull(o, 'resolutionSummary', path),
      validationPerformed: strOrNull(o, 'validationPerformed', path),
      resolvedAt: timestampOrNull(o, 'resolvedAt', path),
      resolvedBy: strOrNull(o, 'resolvedBy', path),
      closedAt: timestampOrNull(o, 'closedAt', path),
      closedBy: strOrNull(o, 'closedBy', path),
      closureNote: strOrNull(o, 'closureNote', path),
      activityTimeline: list(o, 'activityTimeline', path, parseEvent),
    };

    checkInvariants(ticket, assignedAnalyst?.name ?? null);

    return ticket;
  } catch (error) {
    if (error instanceof InvalidRecord) return null;
    throw error;
  }
}
