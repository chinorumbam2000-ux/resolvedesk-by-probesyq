import { useMemo } from 'react';
import { useLoaderData } from 'react-router';
import { X } from 'lucide-react';
import { EmptyQueueState } from '../components/tickets/EmptyQueueState';
import { TicketCardList } from '../components/tickets/TicketCardList';
import { TicketQueueSummary } from '../components/tickets/TicketQueueSummary';
import { TicketQueueToolbar } from '../components/tickets/TicketQueueToolbar';
import { TicketTable } from '../components/tickets/TicketTable';
import { PageHeader } from '../components/ui/PageHeader';
import { APP_NAME } from '../config/app';
import { useTicketQuery } from '../hooks/useTicketQuery';
import type { ticketsLoader } from '../routes/loaders';
import { formatDateTime } from '../utils/format';
import { getLatestActivity } from '../utils/ticketMetrics';
import { createQueueLinkState } from '../utils/ticketDetail';
import { applyTicketQuery, sortOption, type SortKey } from '../utils/ticketQuery';

export function TicketsPage() {
  const { tickets, analysts } = useLoaderData<typeof ticketsLoader>();
  const { query, updateQuery, clearFilters, activeFilterCount } = useTicketQuery(analysts);

  const analystsById = useMemo(() => new Map(analysts.map((a) => [a.id, a])), [analysts]);
  const results = useMemo(() => applyTicketQuery(tickets, query, analystsById), [tickets, query, analystsById]);
  const asOf = getLatestActivity(tickets);
  const linkState = useMemo(() => createQueueLinkState(query), [query]);

  /** Header click: toggle direction on the current column, otherwise use the column's natural order. */
  const handleSort = (key: SortKey) => {
    if (key === query.sort) updateQuery({ dir: query.dir === 'asc' ? 'desc' : 'asc' });
    else updateQuery({ sort: key, dir: sortOption(key).defaultDir });
  };

  return (
    <>
      <title>{`Tickets · ${APP_NAME}`}</title>

      <PageHeader
        title="Tickets"
        description="Application support queue for EHR, LIS, interface, and departmental systems."
        aside={
          asOf && (
            <p className="text-xs text-slate-500">
              Queue as of <time dateTime={asOf}>{formatDateTime(asOf)}</time> ET
            </p>
          )
        }
      />

      <div className="mt-6">
        <TicketQueueToolbar query={query} analysts={analysts} onChange={updateQuery} />
      </div>

      <section
        aria-labelledby="ticket-queue-heading"
        className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
      >
        <h2 id="ticket-queue-heading" className="sr-only">
          Ticket queue
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 md:px-5">
          <TicketQueueSummary tickets={results} total={tickets.length} />
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <X className="size-4" aria-hidden="true" />
              Clear filters
              <span className="sr-only">
                ({activeFilterCount} active)
              </span>
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <EmptyQueueState onClearFilters={clearFilters} />
        ) : (
          <>
            <TicketTable
              tickets={results}
              analystsById={analystsById}
              caption="Support tickets matching the current search and filters"
              sort={{ key: query.sort, dir: query.dir, onSort: handleSort }}
              linkState={linkState}
              className="hidden xl:block"
            />
            <TicketCardList
              tickets={results}
              analystsById={analystsById}
              label="Support tickets matching the current search and filters"
              linkState={linkState}
              className="xl:hidden"
            />
          </>
        )}
      </section>
    </>
  );
}
