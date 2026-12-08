import {
  ACTIVE_STATUSES,
  RESOLVED_STATUSES,
  type Ticket,
  type TicketPriority,
  type TicketStatus,
} from '../types/ticket';

const activeStatuses: readonly TicketStatus[] = ACTIVE_STATUSES;
const resolvedStatuses: readonly TicketStatus[] = RESOLVED_STATUSES;
const urgentPriorities: readonly TicketPriority[] = ['Critical', 'High'];

export const isActive = (ticket: Ticket) => activeStatuses.includes(ticket.status);
export const isResolvedOrClosed = (ticket: Ticket) => resolvedStatuses.includes(ticket.status);

export interface DashboardMetrics {
  /** All tickets still requiring work: New, Open, In Progress, Pending, Escalated. */
  active: number;
  pending: number;
  escalated: number;
  new: number;
  unassigned: number;
  inProgress: number;
  /** Active tickets at Critical or High priority. */
  urgent: number;
  critical: number;
  /** Tickets that reached resolution (Resolved + Closed). */
  resolved: number;
  awaitingClosure: number;
  /** Mean time from creation to resolution, or null if nothing is resolved. */
  averageResolutionMs: number | null;
  /** Number of tickets included in the resolution-time average. */
  resolutionSampleSize: number;
}

export function calculateDashboardMetrics(tickets: Ticket[]): DashboardMetrics {
  const countWhere = (predicate: (t: Ticket) => boolean) => tickets.filter(predicate).length;
  const active = tickets.filter(isActive);

  const resolutionDurations = tickets
    .filter((t) => t.resolvedAt !== null)
    .map((t) => Date.parse(t.resolvedAt as string) - Date.parse(t.createdAt));

  return {
    active: active.length,
    pending: countWhere((t) => t.status === 'Pending'),
    escalated: countWhere((t) => t.status === 'Escalated'),
    new: countWhere((t) => t.status === 'New'),
    unassigned: active.filter((t) => t.assignedAnalystId === null).length,
    inProgress: countWhere((t) => t.status === 'In Progress'),
    urgent: active.filter((t) => urgentPriorities.includes(t.priority)).length,
    critical: active.filter((t) => t.priority === 'Critical').length,
    resolved: countWhere(isResolvedOrClosed),
    awaitingClosure: countWhere((t) => t.status === 'Resolved'),
    averageResolutionMs:
      resolutionDurations.length > 0
        ? resolutionDurations.reduce((sum, ms) => sum + ms, 0) / resolutionDurations.length
        : null,
    resolutionSampleSize: resolutionDurations.length,
  };
}

/** Most recently created tickets first. */
export function getRecentTickets(tickets: Ticket[], limit: number): Ticket[] {
  return [...tickets].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit);
}

/** Timestamp of the latest activity in the dataset ("queue as of"). */
export function getLatestActivity(tickets: Ticket[]): string | null {
  return tickets.reduce<string | null>(
    (latest, t) => (latest === null || Date.parse(t.updatedAt) > Date.parse(latest) ? t.updatedAt : latest),
    null,
  );
}

/** Number of active (unresolved) tickets assigned to each analyst, keyed by analyst id. */
export function countActiveByAnalyst(tickets: Ticket[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tickets) {
    if (t.assignedAnalystId && isActive(t)) counts[t.assignedAnalystId] = (counts[t.assignedAnalystId] ?? 0) + 1;
  }
  return counts;
}
