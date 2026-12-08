import { useMemo } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { Ticket } from '../../types/ticket';
import { calculateDashboardMetrics } from '../../utils/ticketMetrics';

interface TicketQueueSummaryProps {
  /** Tickets matching the current search and filters. */
  tickets: Ticket[];
  total: number;
}

/** One-line queue indicators for the current result set. */
export function TicketQueueSummary({ tickets, total }: TicketQueueSummaryProps) {
  const metrics = useMemo(() => calculateDashboardMetrics(tickets), [tickets]);
  const filtered = tickets.length !== total;

  const indicators = [
    { label: 'unresolved', value: metrics.active },
    { label: 'in progress', value: metrics.inProgress },
    { label: 'escalated', value: metrics.escalated },
    { label: 'unassigned', value: metrics.unassigned },
  ];

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
      <p aria-live="polite" className="text-slate-900">
        <span className="font-semibold tabular-nums">{tickets.length}</span>{' '}
        {tickets.length === 1 ? 'ticket' : 'tickets'}
        {filtered && <span className="text-slate-500"> of {total}</span>}
      </p>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="Result breakdown">
        <li
          className={`inline-flex items-center gap-1 ${metrics.urgent > 0 ? 'font-medium text-red-700' : 'text-slate-500'}`}
        >
          <TriangleAlert className="size-3.5" aria-hidden="true" />
          <span className="tabular-nums">{metrics.urgent}</span> critical/high unresolved
        </li>
        {indicators.map(({ label, value }) => (
          <li key={label} className={value === 0 ? 'text-slate-400' : undefined}>
            <span className="font-medium text-slate-800 tabular-nums">{value}</span> {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
