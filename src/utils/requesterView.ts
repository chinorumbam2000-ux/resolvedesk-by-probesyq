import type {
  Analyst,
  Application,
  Department,
  Ticket,
  TicketCategory,
  TicketImpact,
  TicketPriority,
  TicketStatus,
} from '../types/ticket';

/**
 * What a requester sees of a ticket they submitted: what they reported, its
 * current status and priority, who is working on it, and a plain-language
 * history of its progress. Internal support documentation (investigation
 * notes, escalation details, the reasons analysts recorded, root cause,
 * validation and closure review) is support-team information and is left out.
 *
 * The server builds this view (server/ticketCommands.ts); requesters never
 * receive the full ticket record.
 */
export interface RequesterTicketUpdate {
  id: string;
  timestamp: string;
  message: string;
}

export interface RequesterTicket {
  id: string;
  title: string;
  description: string;
  requester: string;
  requesterRole: string;
  department: Department;
  application: Application;
  module: string | null;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  impact: TicketImpact;
  assignedAnalyst: { name: string; role: string } | null;
  createdAt: string;
  updatedAt: string;
  /** What was done to fix the issue, once resolved. */
  resolutionSummary: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  /** Progress, oldest first. */
  updates: RequesterTicketUpdate[];
}

/** Plain-language progress message for an event, or null for internal-only events. */
function updateMessage(event: Ticket['activityTimeline'][number]): string | null {
  switch (event.type) {
    case 'created':
      return 'Ticket submitted';
    case 'assigned':
      return event.change?.from ? `Reassigned to ${event.change.to}` : `Assigned to ${event.change?.to ?? 'an analyst'}`;
    case 'status_changed':
      return event.change?.from ? `Status changed from ${event.change.from} to ${event.change.to}` : null;
    case 'priority_changed':
      return event.change?.from ? `Priority changed from ${event.change.from} to ${event.change.to}` : null;
    case 'resolved':
      return 'Resolved: the fix was applied and validated';
    case 'closed':
      return 'Closed after review';
    // Notes, escalation details, validation and resolution documentation are internal.
    default:
      return null;
  }
}

export function toRequesterTicket(ticket: Ticket, analysts: readonly Analyst[]): RequesterTicket {
  const analyst = analysts.find((a) => a.id === ticket.assignedAnalystId);
  return {
    id: ticket.id,
    title: ticket.title,
    description: ticket.description,
    requester: ticket.requester,
    requesterRole: ticket.requesterRole,
    department: ticket.department,
    application: ticket.application,
    module: ticket.module,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    impact: { ...ticket.impact },
    assignedAnalyst: analyst ? { name: analyst.name, role: analyst.role } : null,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    resolutionSummary: ticket.resolutionSummary,
    resolvedAt: ticket.resolvedAt,
    closedAt: ticket.closedAt,
    updates: ticket.activityTimeline.flatMap((event) => {
      const message = updateMessage(event);
      return message ? [{ id: event.id, timestamp: event.timestamp, message }] : [];
    }),
  };
}
