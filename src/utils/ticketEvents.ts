import type { ActivityEvent, Analyst, EscalationDestination, TicketPriority, TicketStatus } from '../types/ticket';

/**
 * Audit-event factories. The seed builder and the live analyst workflow both
 * use these, so a seeded ticket and a ticket worked in the demo record the
 * same action in exactly the same way. Each event answers: what changed, from
 * what, to what, who did it, when, and (where relevant) why.
 *
 * Event ids are assigned by the caller (they depend on the ticket's history).
 */

type NewEvent = Omit<ActivityEvent, 'id'>;

const withReason = (message: string, reason?: string | null) => (reason ? `${message} — ${reason}` : message);

export function createdEvent(timestamp: string, requester: string, requesterRole: string): NewEvent {
  return {
    timestamp,
    type: 'created',
    actor: requester,
    message: `Ticket submitted by ${requester} (${requesterRole}) with status New`,
    change: { from: null, to: 'New' },
  };
}

/** The "Ticket created" event, as the first event of a ticket's history. */
export function createTicketCreatedEvent(
  ticketId: string,
  timestamp: string,
  requester: string,
  requesterRole: string,
): ActivityEvent {
  return { id: `${ticketId}-E01`, ...createdEvent(timestamp, requester, requesterRole) };
}

export function assignmentEvent(
  timestamp: string,
  actor: string,
  previousAnalystName: string | null,
  analyst: Analyst,
  reason?: string | null,
): NewEvent {
  const message = previousAnalystName
    ? `Reassigned from ${previousAnalystName} to ${analyst.name} (${analyst.role})`
    : `Assigned to ${analyst.name} (${analyst.role})`;
  return {
    timestamp,
    type: 'assigned',
    actor,
    message: withReason(message, reason),
    change: { from: previousAnalystName, to: analyst.name },
  };
}

export function statusChangeEvent(
  timestamp: string,
  actor: string,
  from: TicketStatus,
  to: TicketStatus,
  reason?: string | null,
): NewEvent {
  return {
    timestamp,
    type: 'status_changed',
    actor,
    message: withReason(`Status changed from ${from} to ${to}`, reason),
    change: { from, to },
  };
}

export function priorityChangeEvent(
  timestamp: string,
  actor: string,
  from: TicketPriority,
  to: TicketPriority,
  reason: string,
): NewEvent {
  return {
    timestamp,
    type: 'priority_changed',
    actor,
    message: withReason(`Priority changed from ${from} to ${to}`, reason),
    change: { from, to },
  };
}

export function noteAddedEvent(timestamp: string, author: string, title: string): NewEvent {
  return {
    timestamp,
    type: 'note_added',
    actor: author,
    message: `Troubleshooting note added: ${title}`,
    change: null,
  };
}

/**
 * The escalation itself: where it went, why, and the receiving team's
 * reference if one was issued. The status change to Escalated is recorded as
 * its own event alongside it.
 */
export function escalatedEvent(
  timestamp: string,
  actor: string,
  destination: EscalationDestination,
  reason: string,
  externalReference?: string | null,
): NewEvent {
  const target = externalReference ? `${destination} (reference ${externalReference})` : destination;
  return {
    timestamp,
    type: 'escalated',
    actor,
    message: withReason(`Escalated to ${target}`, reason),
    change: null,
  };
}

/** The return from an escalation: Escalated → In Progress, naming the escalation it closes out. */
export function escalationReturnEvent(
  timestamp: string,
  actor: string,
  destination: EscalationDestination,
  reason?: string | null,
): NewEvent {
  return {
    timestamp,
    type: 'status_changed',
    actor,
    message: withReason(`Status changed from Escalated to In Progress after the ${destination} escalation`, reason),
    change: { from: 'Escalated', to: 'In Progress' },
  };
}

// ---------------------------------------------------------------------------
// Resolution and closure
// ---------------------------------------------------------------------------

/** Validation of the corrective action: the step that allows a ticket to be resolved. */
export function validationCompletedEvent(timestamp: string, actor: string): NewEvent {
  return { timestamp, type: 'validation_completed', actor, message: 'Validation completed and documented', change: null };
}

/** Root cause and corrective action recorded on the ticket. */
export function resolutionDocumentedEvent(timestamp: string, actor: string): NewEvent {
  return {
    timestamp,
    type: 'resolution_added',
    actor,
    message: 'Root cause and resolution summary documented',
    change: null,
  };
}

/**
 * In Progress → Resolved. When someone other than the assigned analyst
 * resolves the ticket, the owner is named too: resolving never reassigns.
 */
export function resolvedEvent(timestamp: string, actor: string, assignedAnalystName: string | null): NewEvent {
  const owner = assignedAnalystName && assignedAnalystName !== actor ? ` (assigned analyst: ${assignedAnalystName})` : '';
  return {
    timestamp,
    type: 'resolved',
    actor,
    message: `Ticket resolved by ${actor}${owner}`,
    change: { from: 'In Progress', to: 'Resolved' },
  };
}

/** Resolved → Closed after review, with the reviewer's closure note. */
export function closedEvent(timestamp: string, actor: string, closureNote: string): NewEvent {
  return {
    timestamp,
    type: 'closed',
    actor,
    message: withReason(`Ticket closed by ${actor}`, closureNote),
    change: { from: 'Resolved', to: 'Closed' },
  };
}
