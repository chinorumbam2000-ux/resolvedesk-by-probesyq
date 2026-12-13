import type { ActivityEvent, ActivityEventType, Analyst, EscalationRecord, Ticket } from '../types/ticket';
import { facilityDayKey, formatDayHeading } from './format';
import { parseTicketQuery, serializeTicketQuery, type TicketQuery } from './ticketQuery';

/**
 * Pure helpers behind the Ticket Detail workspace. No invented data: every
 * value is read or derived from the ticket record itself.
 */

// ---------------------------------------------------------------------------
// Activity timeline
// ---------------------------------------------------------------------------

/** Short event-type labels for the audit history. */
export const ACTIVITY_EVENT_LABELS: Record<ActivityEventType, string> = {
  created: 'Ticket created',
  assigned: 'Assignment',
  status_changed: 'Status change',
  priority_changed: 'Priority change',
  note_added: 'Investigation note',
  escalated: 'Escalation',
  resolution_added: 'Resolution documented',
  validation_completed: 'Validation',
  resolved: 'Resolved',
  closed: 'Closed',
};

/** Label for one event; a change of assignee reads as a reassignment, a return from escalation as resumed work. */
export function eventLabel(event: ActivityEvent): string {
  if (event.type === 'assigned' && event.change?.from) return 'Reassignment';
  if (event.type === 'status_changed' && event.change?.from === 'Escalated') return 'Investigation resumed';
  return ACTIVITY_EVENT_LABELS[event.type];
}

// ---------------------------------------------------------------------------
// Escalation history
// ---------------------------------------------------------------------------

export interface EscalationEntry {
  escalation: EscalationRecord;
  /** True for the escalation the ticket is currently waiting on. */
  active: boolean;
  /** When and by whom the ticket returned to investigation, if it has. */
  returned: { at: string; by: string } | null;
}

/**
 * Each escalation, oldest first, with what happened next, read from the audit
 * history (escalation records themselves are never edited). The return from an
 * escalation is the first move out of Escalated after it.
 */
export function describeEscalations(ticket: Ticket): EscalationEntry[] {
  const entries: EscalationEntry[] = ticket.escalations.map((escalation) => ({ escalation, active: false, returned: null }));
  let current = -1;
  for (const event of ticket.activityTimeline) {
    if (event.type === 'escalated') current += 1;
    else if (event.change?.from === 'Escalated' && entries[current] && !entries[current].returned) {
      entries[current].returned = { at: event.timestamp, by: event.actor };
    }
  }
  const last = entries.at(-1);
  if (last && ticket.status === 'Escalated' && !last.returned) last.active = true;
  return entries;
}

/** A reason as a sentence: capitalized, ending in punctuation (seed reasons are fragments). */
export function asSentence(text: string): string {
  const trimmed = text.trim();
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

export interface TimelineDay {
  /** Facility calendar day, "2026-11-18". */
  key: string;
  /** "Wednesday, Nov 18, 2026" */
  label: string;
  events: ActivityEvent[];
}

/** Groups events by facility calendar day, oldest first, preserving recorded order within a day. */
export function groupEventsByDay(events: ActivityEvent[]): TimelineDay[] {
  const sorted = [...events].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const days: TimelineDay[] = [];
  for (const event of sorted) {
    const key = facilityDayKey(event.timestamp);
    const current = days.at(-1);
    if (current?.key === key) current.events.push(event);
    else days.push({ key, label: formatDayHeading(event.timestamp), events: [event] });
  }
  return days;
}

/**
 * Whether the timeline should print a separate "by …" line. Messages such as
 * "Ticket resolved by Farai Chikowore" already name the actor.
 */
export function shouldShowActor(event: ActivityEvent): boolean {
  return !event.message.includes(event.actor);
}

// ---------------------------------------------------------------------------
// People and outcome
// ---------------------------------------------------------------------------

/** "Rutendo Moyo, LIS Analyst" for support-team members; other names unchanged. */
export function describePerson(name: string, analysts: Analyst[]): string {
  const analyst = analysts.find((a) => a.name === name);
  return analyst ? `${analyst.name}, ${analyst.role}` : name;
}

/** Elapsed time from creation to resolution, or null while unresolved. */
export function getResolutionDurationMs(ticket: Ticket): number | null {
  return ticket.resolvedAt ? Date.parse(ticket.resolvedAt) - Date.parse(ticket.createdAt) : null;
}

/** The recorded validation event, if validation has been completed. */
export function getValidationEvent(ticket: Ticket): ActivityEvent | undefined {
  return ticket.activityTimeline.findLast((event) => event.type === 'validation_completed');
}

// ---------------------------------------------------------------------------
// Returning to the ticket queue
// ---------------------------------------------------------------------------

/** Router location state attached to links from the ticket queue. */
export interface QueueLinkState {
  queueSearch: string;
}

export function createQueueLinkState(query: TicketQuery): QueueLinkState {
  return { queueSearch: serializeTicketQuery(query).toString() };
}

/**
 * Where "Tickets" in the breadcrumb should lead. When the ticket was opened
 * from a filtered queue, return to that view; the saved query is re-parsed
 * and re-serialized, so stale or tampered history state can only ever yield
 * a valid queue URL.
 */
export function getQueueReturnPath(state: unknown, analysts: Analyst[]): { path: string; hasSavedView: boolean } {
  const saved =
    typeof state === 'object' && state !== null && 'queueSearch' in state && typeof state.queueSearch === 'string'
      ? state.queueSearch
      : '';
  const search = serializeTicketQuery(parseTicketQuery(new URLSearchParams(saved), analysts)).toString();
  return search ? { path: `/tickets?${search}`, hasSavedView: true } : { path: '/tickets', hasSavedView: false };
}

/** Router location state set after the Create Ticket form submits successfully. */
export interface TicketCreatedState {
  createdTicketId: string;
}

/** True when this detail view is the confirmation of the ticket just created. */
export function isJustCreated(state: unknown, ticketId: string): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'createdTicketId' in state &&
    state.createdTicketId === ticketId
  );
}
