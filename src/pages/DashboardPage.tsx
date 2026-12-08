import { useMemo } from 'react';
import { Link, useLoaderData } from 'react-router';
import { ArrowRight, CircleCheckBig, FilePlus2, Inbox, Timer, TriangleAlert, Wrench } from 'lucide-react';
import { MetricCard } from '../components/dashboard/MetricCard';
import { TicketCardList } from '../components/tickets/TicketCardList';
import { TicketTable } from '../components/tickets/TicketTable';
import { PageHeader } from '../components/ui/PageHeader';
import { APP_NAME } from '../config/app';
import type { dashboardLoader } from '../routes/loaders';
import { formatDateTime, formatDuration } from '../utils/format';
import { calculateDashboardMetrics, getLatestActivity, getRecentTickets } from '../utils/ticketMetrics';

const RECENT_TICKET_LIMIT = 7;

export function DashboardPage() {
  const { tickets, analysts } = useLoaderData<typeof dashboardLoader>();

  const metrics = useMemo(() => calculateDashboardMetrics(tickets), [tickets]);
  const recentTickets = useMemo(() => getRecentTickets(tickets, RECENT_TICKET_LIMIT), [tickets]);
  const analystsById = useMemo(() => new Map(analysts.map((a) => [a.id, a])), [analysts]);
  const asOf = getLatestActivity(tickets);

  return (
    <>
      <title>{`Dashboard · ${APP_NAME}`}</title>

      <PageHeader
        title="Support Operations Dashboard"
        description="Clinical application support queue for EHR, laboratory, interface, and departmental systems."
        aside={
          asOf && (
            <p className="text-xs text-slate-500">
              Queue as of <time dateTime={asOf}>{formatDateTime(asOf)}</time> ET
            </p>
          )
        }
      />

      <section aria-labelledby="queue-summary" className="mt-6">
        <h2 id="queue-summary" className="sr-only">
          Queue summary
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
          <MetricCard
            label="Open Tickets"
            value={metrics.active}
            icon={Inbox}
            detail={`All unresolved · ${metrics.pending} pending, ${metrics.escalated} escalated`}
          />
          <MetricCard
            label="New Tickets"
            value={metrics.new}
            icon={FilePlus2}
            detail={`${metrics.unassigned} awaiting triage and assignment`}
          />
          <MetricCard
            label="In Progress"
            value={metrics.inProgress}
            icon={Wrench}
            detail="Under active investigation"
          />
          <MetricCard
            label="Critical / High Priority"
            value={metrics.urgent}
            icon={TriangleAlert}
            tone={metrics.urgent > 0 ? 'attention' : 'default'}
            detail={`Unresolved · ${metrics.critical} critical`}
          />
          <MetricCard
            label="Resolved Tickets"
            value={metrics.resolved}
            icon={CircleCheckBig}
            detail={`Incl. closed · ${metrics.awaitingClosure} awaiting closure`}
          />
          <MetricCard
            label="Average Resolution Time"
            value={metrics.averageResolutionMs === null ? '—' : formatDuration(metrics.averageResolutionMs)}
            icon={Timer}
            detail={`Created to resolved · ${metrics.resolutionSampleSize} tickets`}
          />
        </div>
      </section>

      <section
        aria-labelledby="recent-tickets"
        className="mt-8 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 md:px-5">
          <div>
            <h2 id="recent-tickets" className="text-base font-semibold text-slate-900">
              Recent Tickets
            </h2>
            <p className="text-xs text-slate-500">Most recently submitted tickets across all applications</p>
          </div>
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            View all tickets
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <TicketTable
          tickets={recentTickets}
          analystsById={analystsById}
          caption="Most recently created support tickets"
          className="hidden xl:block"
        />
        <TicketCardList
          tickets={recentTickets}
          analystsById={analystsById}
          label="Most recently created support tickets"
          className="xl:hidden"
        />
      </section>
    </>
  );
}
