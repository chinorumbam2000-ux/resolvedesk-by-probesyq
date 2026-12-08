import { useMemo } from 'react';
import { Link, useLoaderData } from 'react-router';
import { Inbox, SquarePen } from 'lucide-react';
import { PriorityBadge } from '../components/tickets/PriorityBadge';
import { StatusBadge } from '../components/tickets/StatusBadge';
import { PageHeader } from '../components/ui/PageHeader';
import { APP_NAME } from '../config/app';
import type { myTicketsLoader } from '../routes/loaders';
import { RESOLVED_STATUSES, type TicketStatus } from '../types/ticket';
import { formatDateTime, formatDateTimeLong } from '../utils/format';
import type { RequesterTicket } from '../utils/requesterView';

const isOpen = (status: TicketStatus) => !(RESOLVED_STATUSES as readonly TicketStatus[]).includes(status);

/** Open tickets first, then the most recently updated. */
const byAttention = (a: RequesterTicket, b: RequesterTicket) =>
  Number(isOpen(b.status)) - Number(isOpen(a.status)) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

function Updated({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTimeLong(iso)} className="tabular-nums">
      {formatDateTime(iso)} ET
    </time>
  );
}

const createButtonClass =
  'inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-700 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

/**
 * A requester's own tickets and their progress. Requesters never see the
 * support queue or other people's tickets; the API returns only theirs.
 */
export function MyTicketsPage() {
  const { tickets } = useLoaderData<typeof myTicketsLoader>();
  const sorted = useMemo(() => [...tickets].sort(byAttention), [tickets]);
  const openCount = tickets.filter((t) => isOpen(t.status)).length;

  return (
    <>
      <title>{`My Tickets · ${APP_NAME}`}</title>
      <PageHeader
        title="My Tickets"
        description="Issues you have reported, their current status and who is working on them."
        aside={
          <Link to="/tickets/new" className={createButtonClass}>
            <SquarePen className="size-4" aria-hidden="true" />
            Create Ticket
          </Link>
        }
      />

      <section aria-labelledby="my-tickets-title" className="mt-6 rounded-lg border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 id="my-tickets-title" className="text-sm font-semibold text-slate-900">
            Your tickets
          </h2>
          <p className="text-xs text-slate-500" role="status">
            {tickets.length === 0
              ? 'None yet'
              : `${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'} · ${openCount} open`}
          </p>
        </div>

        {sorted.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-slate-100">
              <Inbox className="size-5 text-slate-500" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">You have not reported any issues yet</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
              When you create a ticket, it appears here so you can follow its progress.
            </p>
            <Link to="/tickets/new" className={`mt-5 ${createButtonClass}`}>
              <SquarePen className="size-4" aria-hidden="true" />
              Create Ticket
            </Link>
          </div>
        ) : (
          <>
            {/* Table on wider screens */}
            <table className="hidden w-full text-left text-sm md:table">
              <caption className="sr-only">Your tickets, open tickets first</caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-2.5">Ticket</th>
                  <th scope="col" className="px-3 py-2.5">Status</th>
                  <th scope="col" className="px-3 py-2.5">Priority</th>
                  <th scope="col" className="px-3 py-2.5">Assigned analyst</th>
                  <th scope="col" className="px-5 py-2.5">Last updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sorted.map((ticket) => (
                  <tr key={ticket.id} className="align-top hover:bg-slate-50">
                    <td className="max-w-md px-5 py-3">
                      <Link
                        to={`/tickets/${ticket.id}`}
                        className="rounded-sm font-mono text-xs font-semibold text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      >
                        {ticket.id}
                      </Link>
                      <p className="mt-0.5 font-medium text-slate-900">{ticket.title}</p>
                      <p className="text-xs text-slate-500">{ticket.application}</p>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="px-3 py-3">
                      <PriorityBadge priority={ticket.priority} />
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {ticket.assignedAnalyst?.name ?? <span className="text-slate-500 italic">Awaiting assignment</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                      <Updated iso={ticket.updatedAt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Cards on narrow screens */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {sorted.map((ticket) => (
                <li key={ticket.id} className="px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/tickets/${ticket.id}`}
                      className="rounded-sm font-mono text-xs font-semibold text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {ticket.id}
                    </Link>
                    <StatusBadge status={ticket.status} />
                    <PriorityBadge priority={ticket.priority} />
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900">{ticket.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {ticket.assignedAnalyst ? `Assigned to ${ticket.assignedAnalyst.name}` : 'Awaiting assignment'} · Updated{' '}
                    <Updated iso={ticket.updatedAt} />
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
