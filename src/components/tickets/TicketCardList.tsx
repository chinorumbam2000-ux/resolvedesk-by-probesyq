import { Link } from 'react-router';
import type { Analyst, Ticket } from '../../types/ticket';
import { formatDateTime } from '../../utils/format';
import { AnalystName } from './AnalystName';
import { PriorityBadge } from './PriorityBadge';
import { StatusBadge } from './StatusBadge';

interface TicketCardListProps {
  tickets: Ticket[];
  analystsById: Map<string, Analyst>;
  /** Accessible name for the list. */
  label: string;
  className?: string;
  /** Router state attached to ticket links (e.g. the queue view to return to). */
  linkState?: unknown;
}

/** Stacked ticket list for phones, tablets, and narrow laptops. Each row is one tap target. */
export function TicketCardList({ tickets, analystsById, label, className = '', linkState }: TicketCardListProps) {
  return (
    <ul aria-label={label} className={`divide-y divide-slate-100 ${className}`}>
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link
            to={`/tickets/${ticket.id}`}
            state={linkState}
            className="block px-4 py-3.5 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 md:px-5"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[13px] font-medium text-blue-700">{ticket.id}</span>
              <time dateTime={ticket.createdAt} className="text-xs text-slate-500 tabular-nums">
                {formatDateTime(ticket.createdAt)}
              </time>
            </div>
            <p className="mt-1 text-sm font-medium text-slate-900">{ticket.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {ticket.application === ticket.department
                ? ticket.application
                : `${ticket.application} · ${ticket.department}`}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
              <AnalystName
                analyst={ticket.assignedAnalystId ? analystsById.get(ticket.assignedAnalystId) : undefined}
                showRole={false}
              />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
