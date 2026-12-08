import type { ReactNode } from 'react';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import {
  ESCALATION_DESTINATIONS,
  PRIORITY_DEFINITIONS,
  TICKET_PRIORITIES,
  type Analyst,
  type Ticket,
} from '../../types/ticket';
import { formatDateTime, formatDuration } from '../../utils/format';
import { getResolutionDurationMs } from '../../utils/ticketDetail';
import {
  ACTION_LIMITS,
  ESCALATION_GUIDANCE,
  STATUS_DESCRIPTIONS,
  activeEscalation,
  addInvestigationNote,
  assignTicket,
  changeTicketPriority,
  changeTicketStatus,
  closeTicket,
  escalateTicket,
  getActionAvailability,
  resolveTicket,
  resumeInvestigation,
  statusWithArticle,
  validationGuidanceFor,
  type Actor,
} from '../../utils/ticketWorkflow';
import { ChoiceGroup } from '../form/ChoiceGroup';
import { controlClass } from '../form/controlClass';
import { FormField } from '../form/FormField';
import { PriorityBadge } from '../tickets/PriorityBadge';
import { StatusBadge } from '../tickets/StatusBadge';
import { Dialog } from '../ui/Dialog';
import { ActionDialogForm } from './ActionDialogForm';
import { useActionForm, type ActionSuccess } from './useActionForm';

export interface ActionDialogProps {
  ticket: Ticket;
  actor: Actor;
  analysts: Analyst[];
  onClose: () => void;
  onSuccess: (result: ActionSuccess) => void;
  fallbackFocus: () => HTMLElement | null;
}

function ReasonField({
  id,
  label,
  hint,
  value,
  onChange,
  error,
  limit,
  required = true,
  rows = 3,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  limit: number;
  required?: boolean;
  rows?: number;
}) {
  return (
    <FormField id={id} label={label} required={required} hint={hint} error={error}>
      {(control) => (
        <textarea
          {...control}
          rows={rows}
          maxLength={limit}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={controlClass(Boolean(control['aria-invalid']), 'resize-y py-2 leading-relaxed')}
        />
      )}
    </FormField>
  );
}

/** Reminder shown wherever an analyst types free-text documentation. */
function PhiReminder() {
  return (
    <p className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
      <ShieldAlert className="size-4 shrink-0 text-amber-700" aria-hidden="true" />
      Use synthetic information only. Do not enter PHI.
    </p>
  );
}

const Current = ({ label, children }: { label: string; children: ReactNode }) => (
  <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
    {label}
    {children}
  </p>
);

// ---------------------------------------------------------------------------

export function AssignDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus, workload }: ActionDialogProps & { workload: Record<string, number> }) {
  const current = analysts.find((a) => a.id === ticket.assignedAnalystId);
  const form = useActionForm({
    intent: 'assign',
    ticket,
    actor,
    analysts,
    initial: { analystId: '', reason: '' },
    rule: assignTicket,
    fieldIds: { analystId: 'assign-analyst', reason: 'assign-reason' },
    onSuccess,
  });
  const verb = current ? 'Reassign' : 'Assign';

  return (
    <Dialog
      title={`${verb} ${ticket.id}`}
      description={current ? `Currently assigned to ${current.name}, ${current.role}.` : 'This ticket is not yet assigned.'}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="assign"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel={`${verb} ticket`}
        submittingLabel="Saving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <ChoiceGroup
          id="assign-analyst"
          name="analystId"
          legend={current ? 'Reassign to' : 'Assign to'}
          hint="Active ticket counts help balance the queue."
          value={form.values.analystId}
          onChange={form.set('analystId')}
          error={form.errors.analystId}
          columns="sm:grid-cols-2"
          choices={analysts.map((analyst) => {
            const count = workload[analyst.id] ?? 0;
            const isCurrent = analyst.id === ticket.assignedAnalystId;
            return {
              value: analyst.id,
              label: (
                <span>
                  {analyst.name}
                  {isCurrent && <span className="font-normal text-slate-500"> (current)</span>}
                </span>
              ),
              description: `${analyst.role} · ${count} active ${count === 1 ? 'ticket' : 'tickets'}`,
              disabled: isCurrent,
            };
          })}
        />
        <ReasonField
          id="assign-reason"
          label="Assignment note"
          required={false}
          hint={current ? 'For example, why the ticket is moving to a different analyst.' : 'For example, the skills or context the analyst needs.'}
          value={form.values.reason}
          onChange={form.set('reason')}
          error={form.errors.reason}
          limit={ACTION_LIMITS.assignmentNote.max}
          rows={2}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

export function StatusDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const options = getActionAvailability(ticket).statusOptions;
  const form = useActionForm({
    intent: 'status',
    ticket,
    actor,
    analysts,
    initial: { status: '', reason: '' },
    rule: changeTicketStatus,
    fieldIds: { status: 'status-new', reason: 'status-reason' },
    onSuccess,
  });

  return (
    <Dialog
      title={`Change status of ${ticket.id}`}
      description={
        <Current label="Current status:">
          <StatusBadge status={ticket.status} />
        </Current>
      }
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="status"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Change status"
        submittingLabel="Saving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <ChoiceGroup
          id="status-new"
          name="status"
          legend="New status"
          hint={`Only the next steps allowed for ${statusWithArticle(ticket.status)} ticket are shown.`}
          value={form.values.status}
          onChange={form.set('status')}
          error={form.errors.status}
          choices={options.map((status) => ({
            value: status,
            label: (
              <span>
                <StatusBadge status={status} />
              </span>
            ),
            description: STATUS_DESCRIPTIONS[status],
          }))}
        />
        <ReasonField
          id="status-reason"
          label="Reason for the change"
          hint="Recorded in the activity timeline. For example, “Beginning investigation of interface delivery failure” or “Waiting for the infrastructure team to confirm listener status”."
          value={form.values.reason}
          onChange={form.set('reason')}
          error={form.errors.reason}
          limit={ACTION_LIMITS.reason.max}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

export function PriorityDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const form = useActionForm({
    intent: 'priority',
    ticket,
    actor,
    analysts,
    initial: { priority: '', reason: '' },
    rule: changeTicketPriority,
    fieldIds: { priority: 'priority-new', reason: 'priority-reason' },
    onSuccess,
  });

  return (
    <Dialog
      title={`Change priority of ${ticket.id}`}
      description={
        <Current label="Current priority:">
          <PriorityBadge priority={ticket.priority} />
        </Current>
      }
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="priority"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Change priority"
        submittingLabel="Saving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <ChoiceGroup
          id="priority-new"
          name="priority"
          legend="New priority"
          hint="Base the decision on confirmed clinical and operational impact."
          value={form.values.priority}
          onChange={form.set('priority')}
          error={form.errors.priority}
          columns="sm:grid-cols-2"
          choices={TICKET_PRIORITIES.map((priority) => ({
            value: priority,
            label: (
              <span>
                <PriorityBadge priority={priority} />
                {priority === ticket.priority && <span className="ml-1.5 font-normal text-slate-500">(current)</span>}
              </span>
            ),
            description: PRIORITY_DEFINITIONS[priority],
            disabled: priority === ticket.priority,
          }))}
        />
        <ReasonField
          id="priority-reason"
          label="Reason for the change"
          hint="For example, “Impact confirmed across the entire laboratory department” or “Workaround restored routine testing while the permanent fix is investigated”."
          value={form.values.reason}
          onChange={form.set('reason')}
          error={form.errors.reason}
          limit={ACTION_LIMITS.reason.max}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

export function NoteDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const form = useActionForm({
    intent: 'note',
    ticket,
    actor,
    analysts,
    initial: { title: '', details: '' },
    rule: addInvestigationNote,
    fieldIds: { title: 'note-title', details: 'note-details' },
    onSuccess,
  });

  return (
    <Dialog
      title={`Add investigation note to ${ticket.id}`}
      description="Document what was checked, observed or tested."
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="note"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Add note"
        submittingLabel="Saving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <PhiReminder />
        <FormField
          id="note-title"
          label="Note title"
          required
          hint="A short action label, e.g. “Interface queue reviewed”, “Role assignment checked” or “Workflow reproduced”."
          error={form.errors.title}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              maxLength={ACTION_LIMITS.noteTitle.max}
              value={form.values.title}
              onChange={(event) => form.set('title')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'h-10')}
            />
          )}
        </FormField>
        <ReasonField
          id="note-details"
          label="Investigation details"
          hint="What was checked, what was found, and what it means. For example, “Outbound ORU message located in failed status. Destination connection review required.”"
          value={form.values.details}
          onChange={form.set('details')}
          error={form.errors.details}
          limit={ACTION_LIMITS.noteDetails.max}
          rows={5}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

export function EscalateDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const owner = analysts.find((a) => a.id === ticket.assignedAnalystId);
  const noteCount = ticket.troubleshootingNotes.length;
  const form = useActionForm({
    intent: 'escalate',
    ticket,
    actor,
    analysts,
    initial: { destination: '', reason: '', notes: '', reference: '' },
    rule: escalateTicket,
    fieldIds: {
      destination: 'escalate-destination',
      reason: 'escalate-reason',
      notes: 'escalate-notes',
      reference: 'escalate-reference',
    },
    onSuccess,
  });

  return (
    <Dialog
      title={`Escalate ${ticket.id}`}
      description={
        owner
          ? `Bring in another team. ${owner.name} (${owner.role}) remains the assigned analyst and continues to own the ticket.`
          : 'Bring in another team for support.'
      }
      onClose={onClose}
      fallbackFocus={fallbackFocus}
      size="wide"
    >
      <ActionDialogForm
        intent="escalate"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Escalate ticket"
        submittingLabel="Escalating…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <p className="text-sm text-slate-600">
          {noteCount > 0
            ? `${noteCount} investigation ${noteCount === 1 ? 'note is' : 'notes are'} recorded on this ticket. Summarize the findings below so the receiving team does not repeat them.`
            : 'No investigation notes are recorded yet. Summarize what has been checked so the receiving team does not repeat it.'}
        </p>
        <PhiReminder />
        <ChoiceGroup
          id="escalate-destination"
          name="destination"
          legend="Escalate to"
          hint="Choose the team whose expertise or access is needed."
          value={form.values.destination}
          onChange={form.set('destination')}
          error={form.errors.destination}
          columns="sm:grid-cols-2"
          choices={ESCALATION_DESTINATIONS.map((destination) => ({
            value: destination,
            label: destination,
            description: ESCALATION_GUIDANCE[destination],
          }))}
        />
        <ReasonField
          id="escalate-reason"
          label="Reason for escalation"
          hint="Why this team is needed now. For example, “Outbound HL7 messages continue to fail after application-level troubleshooting. Infrastructure review is required to confirm listener availability.”"
          value={form.values.reason}
          onChange={form.set('reason')}
          error={form.errors.reason}
          limit={ACTION_LIMITS.escalationReason.max}
        />
        <ReasonField
          id="escalate-notes"
          label="Escalation notes"
          hint="What has already been checked, what remains unresolved, and what assistance is being requested."
          value={form.values.notes}
          onChange={form.set('notes')}
          error={form.errors.notes}
          limit={ACTION_LIMITS.escalationNotes.max}
          rows={5}
        />
        <FormField
          id="escalate-reference"
          label="Vendor or external reference"
          hint="A vendor case number, service request or incident ID, if the receiving team issued one."
          error={form.errors.reference}
        >
          {(control) => (
            <input
              {...control}
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={ACTION_LIMITS.externalReference.max}
              value={form.values.reference}
              onChange={(event) => form.set('reference')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'h-10 font-mono')}
            />
          )}
        </FormField>
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

export function ResumeDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const escalation = activeEscalation(ticket);
  const form = useActionForm({
    intent: 'resume',
    ticket,
    actor,
    analysts,
    initial: { reason: '' },
    // The escalation being responded to, as currently shown; the service
    // rejects the change if the ticket has since been escalated elsewhere.
    context: { escalationId: escalation?.id ?? '' },
    rule: resumeInvestigation,
    fieldIds: { reason: 'resume-reason' },
    onSuccess,
  });

  return (
    <Dialog
      title={`Resume investigation on ${ticket.id}`}
      description={<StatusMove from={ticket.status} to="In Progress" />}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="resume"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Resume investigation"
        submittingLabel="Saving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        {escalation && (
          <div className="rounded-md border border-violet-200 bg-violet-50/60 px-3 py-2.5 text-sm text-slate-700">
            <p className="font-medium text-slate-900">Returning from the {escalation.destination} escalation</p>
            <p className="mt-0.5 text-xs break-words text-slate-600">
              Escalated {formatDateTime(escalation.escalatedAt)} ET by {escalation.escalatedBy}
              {escalation.externalReference && (
                <>
                  {' · Reference '}
                  <span className="font-mono">{escalation.externalReference}</span>
                </>
              )}
            </p>
            <p className="mt-1.5 text-xs text-slate-600">The escalation stays in the ticket’s history.</p>
          </div>
        )}
        <PhiReminder />
        <ReasonField
          id="resume-reason"
          label="Reason for resuming"
          hint="What the other team found or did, and what happens next. For example, “Infrastructure Team restored the interface listener. Application analyst is resuming queue recovery and validation.”"
          value={form.values.reason}
          onChange={form.set('reason')}
          error={form.errors.reason}
          limit={ACTION_LIMITS.reason.max}
          rows={4}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

/** "In Progress → Resolved" with badges, for dialog descriptions. */
function StatusMove({ from, to }: { from: Ticket['status']; to: Ticket['status'] }) {
  return (
    <Current label="Status:">
      <StatusBadge status={from} />
      <ArrowRight className="size-4 text-slate-400" aria-hidden="true" />
      <span className="sr-only">to</span>
      <StatusBadge status={to} />
    </Current>
  );
}

export function ResolveDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const owner = analysts.find((a) => a.id === ticket.assignedAnalystId);
  const guidance = validationGuidanceFor(ticket);
  const form = useActionForm({
    intent: 'resolve',
    ticket,
    actor,
    analysts,
    initial: { rootCause: '', resolutionSummary: '', validationPerformed: '' },
    rule: resolveTicket,
    fieldIds: {
      rootCause: 'resolve-root-cause',
      resolutionSummary: 'resolve-summary',
      validationPerformed: 'resolve-validation',
    },
    onSuccess,
  });

  return (
    <Dialog
      title={`Resolve ${ticket.id}`}
      description={<StatusMove from={ticket.status} to="Resolved" />}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
      size="wide"
    >
      <ActionDialogForm
        intent="resolve"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Resolve ticket"
        submittingLabel="Resolving…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <div className="text-sm text-slate-600">
          <p>
            Document the issue in order: <span className="font-medium text-slate-800">cause → corrective action → validation</span>.
            The ticket becomes Resolved only when all three are recorded.
          </p>
          {owner && (
            <p className="mt-1">
              {owner.name === actor.name
                ? `${owner.name} (${owner.role}) is the assigned analyst and will be recorded as resolving the ticket.`
                : `${owner.name} (${owner.role}) remains the assigned analyst; you (${actor.name}) will be recorded as the resolving analyst.`}
            </p>
          )}
        </div>
        <PhiReminder />
        <ReasonField
          id="resolve-root-cause"
          label="1. Root cause"
          hint="The confirmed cause, not a symptom. For example, “The receiving interface listener was unavailable, causing outbound ORU result messages to remain queued.”"
          value={form.values.rootCause}
          onChange={form.set('rootCause')}
          error={form.errors.rootCause}
          limit={ACTION_LIMITS.rootCause.max}
        />
        <ReasonField
          id="resolve-summary"
          label="2. Resolution summary (corrective action)"
          hint="What was changed or done to correct it. For example, “The destination listener was restored and failed outbound result messages were successfully reprocessed.”"
          value={form.values.resolutionSummary}
          onChange={form.set('resolutionSummary')}
          error={form.errors.resolutionSummary}
          limit={ACTION_LIMITS.resolutionSummary.max}
          rows={4}
        />
        <ReasonField
          id="resolve-validation"
          label="3. Validation performed"
          hint={`How correct system behavior was verified after the change. For ${guidance.label}, confirm: ${guidance.checks.join('; ').toLowerCase()}.`}
          value={form.values.validationPerformed}
          onChange={form.set('validationPerformed')}
          error={form.errors.validationPerformed}
          limit={ACTION_LIMITS.validationPerformed.max}
          rows={4}
        />
      </ActionDialogForm>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

/** One documented outcome, shortened for review (the full text is on the ticket). */
function ReviewItem({ label, text }: { label: string; text: string | null }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-slate-600">{label}</dt>
      <dd className="mt-0.5 line-clamp-3 text-sm break-words text-slate-800">{text}</dd>
    </div>
  );
}

export function CloseDialog({ ticket, actor, analysts, onClose, onSuccess, fallbackFocus }: ActionDialogProps) {
  const durationMs = getResolutionDurationMs(ticket);
  const form = useActionForm({
    intent: 'close',
    ticket,
    actor,
    analysts,
    initial: { closureNote: '' },
    rule: closeTicket,
    fieldIds: { closureNote: 'close-note' },
    onSuccess,
  });

  return (
    <Dialog
      title={`Close ${ticket.id}`}
      description={<StatusMove from={ticket.status} to="Closed" />}
      onClose={onClose}
      fallbackFocus={fallbackFocus}
    >
      <ActionDialogForm
        intent="close"
        errors={form.errors}
        submitting={form.submitting}
        submitLabel="Close ticket"
        submittingLabel="Closing…"
        onSubmit={form.submit}
        onCancel={onClose}
      >
        <section aria-label="Resolution under review" className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
          <p className="text-xs text-slate-600">
            Resolved by <span className="font-medium text-slate-800">{ticket.resolvedBy}</span>
            {ticket.resolvedAt && ` on ${formatDateTime(ticket.resolvedAt)} ET`}
            {durationMs !== null && ` · ${formatDuration(durationMs)} to resolution`}
          </p>
          <dl className="mt-2 space-y-2">
            <ReviewItem label="Root cause" text={ticket.rootCause} />
            <ReviewItem label="Resolution" text={ticket.resolutionSummary} />
            <ReviewItem label="Validation" text={ticket.validationPerformed} />
          </dl>
        </section>
        <p className="text-sm text-slate-600">Closing makes the ticket read-only. It cannot be reopened in this release.</p>
        <PhiReminder />
        <ReasonField
          id="close-note"
          label="Closure note"
          hint="The outcome of the closure review. For example, “Resolution and validation reviewed. No further issues reported.”"
          value={form.values.closureNote}
          onChange={form.set('closureNote')}
          error={form.errors.closureNote}
          limit={ACTION_LIMITS.closureNote.max}
        />
      </ActionDialogForm>
    </Dialog>
  );
}
