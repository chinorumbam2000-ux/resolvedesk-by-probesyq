import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, ChevronRight, CircleCheckBig, FileText, History, Info } from 'lucide-react';
import { APP_NAME } from '../../config/app';
import type { TicketStatus } from '../../types/ticket';
import { formatDateTime, formatDateTimeLong } from '../../utils/format';
import type { RequesterTicket } from '../../utils/requesterView';
import { DetailSection } from '../ticket-detail/DetailSection';
import { ImpactPanel } from '../ticket-detail/ImpactPanel';
import { TicketCreatedNotice } from '../ticket-detail/TicketCreatedNotice';
import { PriorityBadge } from '../tickets/PriorityBadge';
import { StatusBadge } from '../tickets/StatusBadge';

/** What each status means for the person who reported the issue. */
const REQUESTER_STATUS_MESSAGES: Record<TicketStatus, string> = {
  New: 'Your ticket has been received and is waiting for the support team to review it.',
  Open: 'An analyst has reviewed your ticket and taken ownership of it.',
  'In Progress': 'An analyst is actively working on this issue.',
  Pending: 'Work is paused while the support team waits on information or a scheduled step. They will contact you if they need anything.',
  Escalated: 'Your ticket has been referred to a specialist team. Your assigned analyst remains your contact.',
  Resolved: 'The issue has been fixed and the fix was checked. The ticket will be closed after a final review.',
  Closed: 'This ticket is closed. If the problem comes back, create a new ticket.',
};

const STEPS = ['Submitted', 'Assigned', 'In progress', 'Resolved', 'Closed'] as const;
const STEP_FOR_STATUS: Record<TicketStatus, number> = {
  New: 0,
  Open: 1,
  'In Progress': 2,
  Pending: 2,
  Escalated: 2,
  Resolved: 3,
  Closed: 4,
};

function Timestamp({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTimeLong(iso)} className="tabular-nums">
      {formatDateTime(iso)} ET
    </time>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm break-words text-slate-800">{children}</dd>
    </div>
  );
}

function ProgressSteps({ status }: { status: TicketStatus }) {
  const current = STEP_FOR_STATUS[status];
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label="Progress">
      {STEPS.map((step, index) => {
        const done = index < current || (index === current && status === 'Closed');
        const isCurrent = index === current;
        return (
          <li key={step} aria-current={isCurrent ? 'step' : undefined} className="min-w-0">
            <div className={`h-1.5 rounded-full ${index <= current ? 'bg-blue-600' : 'bg-slate-200'}`} aria-hidden="true" />
            <p
              className={`mt-1.5 flex items-center gap-1 text-[11px] leading-tight sm:text-xs ${isCurrent ? 'font-semibold text-slate-900' : index < current ? 'text-slate-700' : 'text-slate-500'}`}
            >
              {done && <Check className="hidden size-3.5 shrink-0 text-blue-700 sm:block" aria-hidden="true" />}
              <span className="min-w-0 break-words">{step}</span>
              <span className="sr-only">{isCurrent ? ' (current)' : index < current ? ' (done)' : ' (not yet)'}</span>
            </p>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * A requester's view of their own ticket: what they reported, where it is,
 * who is working on it, and its progress. Read-only: requesters have no
 * analyst controls (and the API would refuse them).
 */
export function RequesterTicketView({ ticket, justCreated }: { ticket: RequesterTicket; justCreated: boolean }) {
  return (
    <>
      <title>{`${ticket.id} · ${ticket.title} · ${APP_NAME}`}</title>

      {justCreated && <TicketCreatedNotice ticketId={ticket.id} />}

      <header>
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
            <li>
              <Link
                to="/my-tickets"
                className="rounded-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                My Tickets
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
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-balance text-slate-900 sm:text-2xl">{ticket.title}</h1>

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-slate-100 pt-4 md:grid-cols-3">
            <Field label="Application">{ticket.application}</Field>
            <Field label="Module">{ticket.module ?? <span className="text-slate-500 italic">Not specified</span>}</Field>
            <Field label="Category">{ticket.category}</Field>
            <Field label="Department">{ticket.department}</Field>
            <Field label="Submitted by">
              <span className="block">{ticket.requester}</span>
              <span className="block text-xs text-slate-500">{ticket.requesterRole}</span>
            </Field>
            <Field label="Assigned analyst">
              {ticket.assignedAnalyst ? (
                <>
                  <span className="block">{ticket.assignedAnalyst.name}</span>
                  <span className="block text-xs text-slate-500">{ticket.assignedAnalyst.role}</span>
                </>
              ) : (
                <span className="text-slate-500 italic">Awaiting assignment</span>
              )}
            </Field>
            <Field label="Submitted">
              <Timestamp iso={ticket.createdAt} />
            </Field>
            <Field label="Last updated">
              <Timestamp iso={ticket.updatedAt} />
            </Field>
          </dl>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="ticket-status-title" className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h2 id="ticket-status-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Info className="size-4 text-slate-400" aria-hidden="true" />
              Current status: {ticket.status}
            </h2>
            <p className="mt-2 text-sm text-slate-700" data-testid="requester-status-message">
              {REQUESTER_STATUS_MESSAGES[ticket.status]}
            </p>
            <div className="mt-4">
              <ProgressSteps status={ticket.status} />
            </div>
          </section>

          {ticket.resolutionSummary && (
            <DetailSection title="Resolution" icon={CircleCheckBig}>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">{ticket.resolutionSummary}</p>
              {ticket.resolvedAt && (
                <p className="mt-2 text-xs text-slate-500">
                  Resolved <Timestamp iso={ticket.resolvedAt} />
                  {ticket.closedAt && (
                    <>
                      {' · '}Closed <Timestamp iso={ticket.closedAt} />
                    </>
                  )}
                </p>
              )}
            </DetailSection>
          )}

          <DetailSection title="Issue Description" icon={FileText}>
            <p className="text-sm leading-relaxed whitespace-pre-line text-slate-800">{ticket.description}</p>
          </DetailSection>

          <ImpactPanel impact={ticket.impact} />
        </div>

        <DetailSection title="Progress" icon={History} aside={`${ticket.updates.length} ${ticket.updates.length === 1 ? 'update' : 'updates'}`}>
          <ol className="space-y-4" aria-label="Ticket updates, oldest first">
            {ticket.updates.map((update) => (
              <li key={update.id} className="relative border-l-2 border-slate-200 pl-3">
                <p className="text-sm font-medium text-slate-800">{update.message}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  <Timestamp iso={update.timestamp} />
                </p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-slate-500">
            The support team records its investigation separately. Your analyst will contact you if they need more
            information.
          </p>
        </DetailSection>
      </div>
    </>
  );
}
