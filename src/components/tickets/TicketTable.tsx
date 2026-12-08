import { Link } from 'react-router';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { Analyst, Ticket } from '../../types/ticket';
import { formatDate, formatDateTimeLong, formatTime } from '../../utils/format';
import type { SortDirection, SortKey } from '../../utils/ticketQuery';
import { AnalystName } from './AnalystName';
import { PriorityBadge } from './PriorityBadge';
import { StatusBadge } from './StatusBadge';

interface TicketTableProps {
  tickets: Ticket[];
  analystsById: Map<string, Analyst>;
  /** Screen-reader description of the table. */
  caption: string;
  /** When provided, sortable column headers become buttons. */
  sort?: { key: SortKey; dir: SortDirection; onSort: (key: SortKey) => void };
  className?: string;
  /** Router state attached to ticket links (e.g. the queue view to return to). */
  linkState?: unknown;
}

interface Column {
  label: string;
  sortKey?: SortKey;
  className: string;
}

const columns: Column[] = [
  { label: 'Ticket ID', sortKey: 'id', className: 'py-2.5 pr-2.5 pl-4 whitespace-nowrap' },
  { label: 'Title', sortKey: 'title', className: 'px-2.5 py-2.5' },
  { label: 'Application', className: 'px-2.5 py-2.5' },
  { label: 'Department', className: 'px-2.5 py-2.5' },
  { label: 'Priority', sortKey: 'priority', className: 'px-2.5 py-2.5' },
  { label: 'Status', sortKey: 'status', className: 'px-2.5 py-2.5' },
  { label: 'Assigned Analyst', sortKey: 'analyst', className: 'px-2.5 py-2.5' },
  { label: 'Created', sortKey: 'created', className: 'py-2.5 pr-4 pl-2.5' },
];

const linkFocus = 'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

function HeaderCell({ column, sort }: { column: Column; sort: TicketTableProps['sort'] }) {
  if (!sort || !column.sortKey) {
    return (
      <th scope="col" className={column.className}>
        {column.label}
      </th>
    );
  }

  const isSorted = sort.key === column.sortKey;
  const Icon = !isSorted ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  const sortKey = column.sortKey;

  return (
    <th
      scope="col"
      className={column.className}
      aria-sort={isSorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <button
        type="button"
        onClick={() => sort.onSort(sortKey)}
        className={`-mx-1 inline-flex items-center gap-1 rounded-sm px-1 text-left hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 ${isSorted ? 'text-slate-900' : ''}`}
      >
        {column.label}
        <Icon className={`size-3.5 ${isSorted ? 'text-blue-700' : 'text-slate-400'}`} aria-hidden="true" />
      </button>
    </th>
  );
}

/** Operations-style ticket table for wide screens. */
export function TicketTable({ tickets, analystsById, caption, sort, className = '', linkState }: TicketTableProps) {
  return (
    <div className={`overflow-x-auto ${className}`}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
          <tr>
            {columns.map((column) => (
              <HeaderCell key={column.label} column={column} sort={sort} />
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.map((ticket) => (
            <tr key={ticket.id} className="align-top hover:bg-slate-50">
              <td className="py-3 pr-2.5 pl-4 whitespace-nowrap">
                <Link
                  to={`/tickets/${ticket.id}`}
                  state={linkState}
                  className={`font-mono text-[13px] font-medium text-blue-700 hover:text-blue-900 hover:underline ${linkFocus}`}
                >
                  {ticket.id}
                </Link>
              </td>
              <td className="min-w-48 px-2.5 py-3">
                <Link
                  to={`/tickets/${ticket.id}`}
                  state={linkState}
                  className={`line-clamp-2 font-medium text-slate-900 hover:text-blue-800 ${linkFocus}`}
                  tabIndex={-1}
                >
                  {ticket.title}
                </Link>
                <span className="mt-0.5 block text-xs text-slate-500">{ticket.category}</span>
              </td>
              <td className="px-2.5 py-3 text-slate-800">{ticket.application}</td>
              <td className="px-2.5 py-3 text-slate-700">{ticket.department}</td>
              <td className="px-2.5 py-3">
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td className="px-2.5 py-3">
                <StatusBadge status={ticket.status} />
              </td>
              <td className="min-w-32 px-2.5 py-3">
                <AnalystName
                  analyst={ticket.assignedAnalystId ? analystsById.get(ticket.assignedAnalystId) : undefined}
                />
              </td>
              <td className="py-3 pr-4 pl-2.5 whitespace-nowrap tabular-nums">
                <time dateTime={ticket.createdAt} title={formatDateTimeLong(ticket.createdAt)}>
                  <span className="block text-slate-800">{formatDate(ticket.createdAt)}</span>
                  <span className="block text-xs text-slate-500">{formatTime(ticket.createdAt)}</span>
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
