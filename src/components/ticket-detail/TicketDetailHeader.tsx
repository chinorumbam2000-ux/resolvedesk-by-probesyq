import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import type { Analyst, Ticket } from '../../types/ticket';
import { formatDateTime, formatDateTimeLong, formatDuration } from '../../utils/format';
import { getResolutionDurationMs } from '../../utils/ticketDetail';
import { activeEscalation } from '../../utils/ticketWorkflow';
import { AnalystName } from '../tickets/AnalystName';
import { PriorityBadge } from '../tickets/PriorityBadge';
import { StatusBadge } from '../tickets/StatusBadge';

interface TicketDetailHeaderProps {
  ticket: Ticket;
  assignedAnalyst: Analyst | undefined;
  queuePath: string;
  hasSavedView: boolean;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm break-words text-slate-800">{children}</dd>
    </div>
  );
}

function Timestamp({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTimeLong(iso)} className="tabular-nums">
      {formatDateTime(iso)} ET
    </time>
  );
}

export function TicketDetailHeader({ ticket, assignedAnalyst, queuePath, hasSavedView }: TicketDetailHeaderProps) {
  const escalation = activeEscalation(ticket);
  const resolutionMs = getResolutionDurationMs(ticket);

  return (
    <header>
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
          <li>
            <Link
              to={queuePath}
              className="rounded-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Tickets
              {hasSavedView && <span className="font-normal text-slate-500"> (your queue view)</span>}
            </Link>
          </li>
          <li className="flex items-center gap-1">
            <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
            <span className="font-mono text-slate-700" aria-current="page">
              {ticket.id}
            </span>
          </li>
        </ol>
      </nav>

      <div className="mt-3 rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-blue-800">{ticket.id}</span>
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
        </div>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-balance text-slate-900 sm:text-2xl">
          {ticket.title}
        </h1>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-100 pt-4 md:grid-cols-3">
          <Field label="Application">{ticket.application}</Field>
          <Field label="Module">
            {ticket.module ?? <span className="text-slate-500 italic">Not specified</span>}
          </Field>
          <Field label="Category">{ticket.category}</Field>
          <Field label="Department">{ticket.department}</Field>
          <Field label="Requester">
            <span className="block">{ticket.requester}</span>
            <span className="block text-xs text-slate-500">{ticket.requesterRole}</span>
          </Field>
          <Field label="Assigned analyst">
            <AnalystName analyst={assignedAnalyst} />
          </Field>
          {escalation && (
            <Field label="Escalated to">
              <span className="block">{escalation.destination}</span>
              <span className="block text-xs text-slate-500">Awaiting response</span>
            </Field>
          )}
          <Field label="Created">
            <Timestamp iso={ticket.createdAt} />
          </Field>
          <Field label="Last updated">
            <Timestamp iso={ticket.updatedAt} />
          </Field>
          {resolutionMs !== null && <Field label="Time to resolution">{formatDuration(resolutionMs)}</Field>}
        </dl>
      </div>
    </header>
  );
}
