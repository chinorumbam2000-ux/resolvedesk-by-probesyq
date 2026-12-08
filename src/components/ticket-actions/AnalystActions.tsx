import { useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Archive,
  CircleCheckBig,
  ClipboardCheck,
  CornerUpRight,
  Flag,
  Lock,
  NotebookPen,
  RotateCcw,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { can, type AuthUser } from '../../auth/permissions';
import type { Analyst, Ticket } from '../../types/ticket';
import { activeEscalation, getActionAvailability, type Actor } from '../../utils/ticketWorkflow';
import {
  AssignDialog,
  CloseDialog,
  EscalateDialog,
  NoteDialog,
  PriorityDialog,
  ResolveDialog,
  ResumeDialog,
  StatusDialog,
} from './ActionDialogs';
import type { ActionSuccess } from './useActionForm';

type OpenDialog = 'assign' | 'status' | 'priority' | 'note' | 'escalate' | 'resume' | 'resolve' | 'close' | null;

interface AnalystActionsProps {
  ticket: Ticket;
  analysts: Analyst[];
  /** The signed-in user; their role decides which actions are offered (the API enforces the same). */
  user: AuthUser;
  /** Who the audit history records for this user. */
  actor: Actor;
  workload: Record<string, number>;
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  describedBy,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-haspopup="dialog"
      className="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-center text-sm leading-tight font-medium text-slate-700 shadow-xs hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:shadow-none"
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

const analystName = (analysts: Analyst[], id: string | null) => analysts.find((a) => a.id === id)?.name;

function confirmation({ intent, ticket }: ActionSuccess, analysts: Analyst[]): string {
  switch (intent) {
    case 'assign': {
      const name = analystName(analysts, ticket.assignedAnalystId);
      return ticket.activityTimeline.at(-1)?.change?.from ? `Ticket reassigned to ${name}.` : `Ticket assigned to ${name}.`;
    }
    case 'status':
      return `Status changed to ${ticket.status}.`;
    case 'priority':
      return `Priority changed to ${ticket.priority}.`;
    case 'note':
      return 'Investigation note added.';
    case 'escalate':
      return `Ticket escalated to ${ticket.escalations.at(-1)?.destination}. ${analystName(analysts, ticket.assignedAnalystId)} remains the assigned analyst.`;
    case 'resume':
      return 'Investigation resumed. Status changed to In Progress.';
    case 'resolve':
      return 'Ticket resolved. Root cause, corrective action and validation recorded; awaiting closure review.';
    case 'close':
      return 'Ticket closed after review. It is now read-only.';
  }
}

/**
 * The analyst's workspace for a ticket: assign, move through the lifecycle,
 * adjust priority, document investigation, escalate to (and return from)
 * another team, resolve with documented cause, corrective action and
 * validation, and close after review. What is offered comes from the shared
 * workflow rules; the ticket API enforces the same rules when saving.
 */
export function AnalystActions({ ticket, analysts, user, actor, workload }: AnalystActionsProps) {
  const [open, setOpen] = useState<OpenDialog>(null);
  const [notice, setNotice] = useState<{ ticketId: string; message: string } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const rules = getActionAvailability(ticket);
  // What the ticket's state allows, limited to what the user's role allows.
  const availability = {
    ...rules,
    statusOptions: can(user, 'ticket:change_status') ? rules.statusOptions : [],
    escalate: rules.escalate && can(user, 'ticket:escalate'),
    resume: rules.resume && can(user, 'ticket:resume'),
    resolve: rules.resolve && can(user, 'ticket:resolve'),
    close: rules.close && can(user, 'ticket:close'),
  };
  const allowed = {
    assign: can(user, 'ticket:assign'),
    status: can(user, 'ticket:change_status'),
    priority: can(user, 'ticket:change_priority'),
    note: can(user, 'ticket:add_note'),
    escalate: can(user, 'ticket:escalate'),
  };
  const escalation = activeEscalation(ticket);
  const owner = analystName(analysts, ticket.assignedAnalystId);

  const close = () => setOpen(null);
  const onSuccess = (result: ActionSuccess) => {
    setNotice({ ticketId: ticket.id, message: confirmation(result, analysts) });
    setOpen(null);
  };
  const dialogProps = {
    ticket,
    actor,
    analysts,
    onClose: close,
    onSuccess,
    fallbackFocus: () => sectionRef.current,
  };
  const shownNotice = notice?.ticketId === ticket.id ? notice : null;

  // Why Change Status / Escalate are unavailable; one explanation when they share it.
  const statusReason = escalation ? null : availability.statusUnavailableReason;
  const escalateReason = escalation ? null : availability.escalateUnavailableReason;
  const escalateReasonId = escalateReason && escalateReason === statusReason ? 'status-unavailable-reason' : 'escalate-unavailable-reason';

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="analyst-actions-title"
      className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-3.5 shadow-xs focus:outline-none sm:px-5"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 id="analyst-actions-title" className="text-sm font-semibold text-slate-900">
            Analyst actions
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Acting as <span className="font-medium text-slate-700">{actor.name}</span>, {actor.role}
          </p>
        </div>

        {availability.readOnlyMessage ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p className="flex items-center gap-2 text-sm text-slate-600">
              {availability.close ? (
                <ClipboardCheck className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
              ) : (
                <Lock className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
              )}
              {availability.readOnlyMessage}
            </p>
            {availability.close && (
              <div className="grid grid-cols-1 sm:flex" role="group" aria-label="Ticket actions">
                <ActionButton icon={Archive} label="Close ticket" onClick={() => setOpen('close')} />
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Ticket actions">
            {allowed.assign && (
              <ActionButton
                icon={UserCheck}
                label={ticket.assignedAnalystId ? 'Reassign' : 'Assign ticket'}
                onClick={() => setOpen('assign')}
              />
            )}
            {!availability.resume && allowed.status && (
              <ActionButton
                icon={ArrowRightLeft}
                label="Change status"
                onClick={() => setOpen('status')}
                disabled={availability.statusOptions.length === 0}
                describedBy={statusReason ? 'status-unavailable-reason' : undefined}
              />
            )}
            {allowed.priority && <ActionButton icon={Flag} label="Change priority" onClick={() => setOpen('priority')} />}
            {allowed.note && <ActionButton icon={NotebookPen} label="Add note" onClick={() => setOpen('note')} />}
            {availability.resume ? (
              <ActionButton icon={RotateCcw} label="Resume investigation" onClick={() => setOpen('resume')} />
            ) : (
              allowed.escalate && (
              <ActionButton
                icon={CornerUpRight}
                label="Escalate ticket"
                onClick={() => setOpen('escalate')}
                disabled={!availability.escalate}
                describedBy={escalateReason ? escalateReasonId : undefined}
              />
              )
            )}
            {availability.resolve && (
              <ActionButton icon={CircleCheckBig} label="Resolve ticket" onClick={() => setOpen('resolve')} />
            )}
          </div>
        )}
      </div>

      {statusReason && (
        <p id="status-unavailable-reason" className="mt-2 text-xs text-slate-500 lg:text-right">
          {statusReason}
        </p>
      )}
      {escalateReason && escalateReasonId === 'escalate-unavailable-reason' && (
        <p id="escalate-unavailable-reason" className="mt-2 text-xs text-slate-500 lg:text-right">
          {escalateReason}
        </p>
      )}

      {escalation && (
        <p className="mt-3 flex items-start gap-2 rounded-md border border-violet-200 bg-violet-50/60 px-3 py-2 text-sm text-slate-700">
          <CornerUpRight className="mt-0.5 size-4 shrink-0 text-violet-700" aria-hidden="true" />
          <span>
            Escalated to <span className="font-medium text-slate-900">{escalation.destination}</span>, awaiting response.
            {owner && ` ${owner} remains the assigned analyst.`} Status changes are paused until investigation resumes.
          </span>
        </p>
      )}

      {/* Live region: always rendered so confirmations are announced. */}
      <div role="status" className="empty:hidden">
        {shownNotice && (
          <p className="mt-3 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <CircleCheckBig className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>
              {shownNotice.message} Recorded in the activity timeline.
            </span>
          </p>
        )}
      </div>

      {open === 'assign' && <AssignDialog {...dialogProps} workload={workload} />}
      {open === 'status' && <StatusDialog {...dialogProps} />}
      {open === 'priority' && <PriorityDialog {...dialogProps} />}
      {open === 'note' && <NoteDialog {...dialogProps} />}
      {open === 'escalate' && <EscalateDialog {...dialogProps} />}
      {open === 'resume' && <ResumeDialog {...dialogProps} />}
      {open === 'resolve' && <ResolveDialog {...dialogProps} />}
      {open === 'close' && <CloseDialog {...dialogProps} />}
    </section>
  );
}
