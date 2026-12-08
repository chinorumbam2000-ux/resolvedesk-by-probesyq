import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronDown, CircleAlert, LoaderCircle } from 'lucide-react';
import {
  APPLICATIONS,
  APPLICATION_MODULES,
  DEPARTMENTS,
  IMPACT_SCOPES,
  PRIORITY_DEFINITIONS,
  REQUESTER_ROLES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type Application,
} from '../../types/ticket';
import {
  accountRequesterFields,
  DRAFT_FIELD_ORDER,
  EMPTY_DRAFT,
  INTAKE_LIMITS,
  validateTicketDraft,
  type DraftErrors,
  type DraftField,
  type TicketDraft,
} from '../../utils/ticketIntake';
import { PriorityBadge } from '../tickets/PriorityBadge';
import { ChoiceGroup } from '../form/ChoiceGroup';
import { ErrorSummary, type SummaryError } from './ErrorSummary';
import { controlClass } from '../form/controlClass';
import { FormField, type ControlProps } from '../form/FormField';
import { SubmitError } from './submitError';

interface CreateTicketFormProps {
  /**
   * Creates the ticket. Resolves with nothing on success (the page navigates
   * away), resolves with field errors if the service rejects the draft, and
   * rejects on any other failure (with a SubmitError to explain it).
   */
  onSubmit: (draft: TicketDraft) => Promise<DraftErrors | undefined>;
  /**
   * The signed-in requester submitting for themself: their name and role are
   * shown, not asked for (the API takes them from the account). Without it,
   * support staff enter the requester's details.
   */
  requester?: { name: string; jobTitle: string } | null;
  /** Where Cancel goes. */
  cancelPath?: string;
}

const DEFAULT_SUBMIT_FAILURE = 'The ticket could not be created. Your entries are still here. Please try again.';

/** Element ids, used for labels and for error-summary links. */
const FIELD_IDS: Record<DraftField, string> = {
  requesterName: 'requester-name',
  requesterRole: 'requester-role',
  requesterRoleOther: 'requester-role-other',
  department: 'department',
  title: 'ticket-title',
  description: 'description',
  application: 'application',
  module: 'module',
  category: 'category',
  impactScope: 'impact-scope',
  patientCareImpact: 'patient-care-impact',
  impactDescription: 'impact-description',
  workaround: 'workaround',
  priority: 'priority',
};

/** Radio groups are focused through their first option. */
const SUMMARY_TARGETS: Partial<Record<DraftField, string>> = {
  patientCareImpact: 'patient-care-impact-yes',
  priority: 'priority-critical',
};

function SelectControl({
  control,
  value,
  onChange,
  placeholder,
  options,
  disabled = false,
}: {
  control: ControlProps;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  options: readonly string[];
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <select
        {...control}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={controlClass(Boolean(control['aria-invalid']), 'h-10 appearance-none truncate pr-9')}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
}

function FormSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-100 px-4 py-3.5 sm:px-6">
        <h2 id={id} className="text-base font-semibold text-slate-900">
          {title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
      </div>
      <div className="grid grid-cols-1 gap-5 px-4 py-5 sm:grid-cols-2 sm:px-6">{children}</div>
    </section>
  );
}

export function CreateTicketForm({ onSubmit, requester = null, cancelPath = '/tickets' }: CreateTicketFormProps) {
  const [draft, setDraft] = useState<TicketDraft>(() =>
    requester ? { ...EMPTY_DRAFT, ...accountRequesterFields(requester.name, requester.jobTitle) } : EMPTY_DRAFT,
  );
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serviceErrors, setServiceErrors] = useState<DraftErrors | null>(null);
  const [submitFailure, setSubmitFailure] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);

  // After the first submit attempt, errors update live as the requester corrects fields.
  const validation = validateTicketDraft(draft);
  const errors: DraftErrors = attempted ? (serviceErrors ?? (validation.ok ? {} : validation.errors)) : {};
  const summary: SummaryError[] = DRAFT_FIELD_ORDER.flatMap((field) => {
    const message = errors[field];
    return message ? [{ targetId: SUMMARY_TARGETS[field] ?? FIELD_IDS[field], message }] : [];
  });

  useEffect(() => {
    if (focusRequest > 0) summaryRef.current?.focus();
  }, [focusRequest]);

  const set = (field: DraftField) => (value: string) => {
    setServiceErrors(null);
    setDraft((current) => {
      const next = { ...current, [field]: value };
      // A module only makes sense within its application.
      if (field === 'application' && !(APPLICATION_MODULES[value as Application] ?? []).includes(current.module)) {
        next.module = '';
      }
      if (field === 'requesterRole' && value !== 'Other') next.requesterRoleOther = '';
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setAttempted(true);
    setSubmitFailure(null);
    if (!validation.ok) {
      setFocusRequest((n) => n + 1);
      return;
    }
    setSubmitting(true);
    try {
      const fieldErrors = await onSubmit(draft);
      if (!fieldErrors) return; // Created: the page navigates to the new ticket.
      setServiceErrors(fieldErrors);
      setFocusRequest((n) => n + 1);
    } catch (error) {
      setSubmitFailure(error instanceof SubmitError ? error.message : DEFAULT_SUBMIT_FAILURE);
    }
    setSubmitting(false);
  };

  const modules = draft.application ? (APPLICATION_MODULES[draft.application as Application] ?? []) : [];

  const field = (name: DraftField) => ({ id: FIELD_IDS[name], error: errors[name] });

  return (
    <form noValidate onSubmit={handleSubmit} aria-label="Create ticket" className="space-y-6">
      {summary.length > 0 && <ErrorSummary ref={summaryRef} errors={summary} />}

      <p className="text-sm text-slate-600">
        Fields marked <span className="font-medium text-rose-700">*</span> are required.
      </p>

      <FormSection
        id="section-requester"
        title="Requester Information"
        description={
          requester
            ? 'Taken from your account. Support uses this to follow up.'
            : 'Who is reporting the issue. Support uses this to follow up.'
        }
      >
        {requester ? (
          <div className="rounded-md bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200 ring-inset sm:col-span-2" data-testid="submitting-as">
            <p className="text-xs font-medium text-slate-500">Submitting as</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900">{requester.name}</p>
            <p className="text-xs text-slate-600">{requester.jobTitle}</p>
          </div>
        ) : (
          <>
            <FormField {...field('requesterName')} label="Requester name" required className="sm:col-span-2">
              {(control) => (
                <input
                  {...control}
                  type="text"
                  autoComplete="name"
                  maxLength={INTAKE_LIMITS.requesterName.max}
                  value={draft.requesterName}
                  onChange={(event) => set('requesterName')(event.target.value)}
                  className={controlClass(Boolean(control['aria-invalid']), 'h-10 sm:max-w-md')}
                />
              )}
            </FormField>

            <div className="space-y-4">
              <FormField {...field('requesterRole')} label="Requester role" required>
                {(control) => (
                  <SelectControl
                    control={control}
                    value={draft.requesterRole}
                    onChange={set('requesterRole')}
                    placeholder="Select role"
                    options={REQUESTER_ROLES}
                  />
                )}
              </FormField>
              {draft.requesterRole === 'Other' && (
                <FormField {...field('requesterRoleOther')} label="Role title" required hint="For example, Unit Secretary.">
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      autoComplete="organization-title"
                      maxLength={INTAKE_LIMITS.requesterRoleOther.max}
                      value={draft.requesterRoleOther}
                      onChange={(event) => set('requesterRoleOther')(event.target.value)}
                      className={controlClass(Boolean(control['aria-invalid']), 'h-10')}
                    />
                  )}
                </FormField>
              )}
            </div>
          </>
        )}

        <FormField {...field('department')} label="Department" required>
          {(control) => (
            <SelectControl
              control={control}
              value={draft.department}
              onChange={set('department')}
              placeholder="Select department"
              options={DEPARTMENTS}
            />
          )}
        </FormField>
      </FormSection>

      <FormSection
        id="section-issue"
        title="Issue Information"
        description="What is happening and which system is affected."
      >
        <FormField
          {...field('title')}
          label="Ticket title"
          required
          hint={`A short summary, e.g. “Lab results not displaying in EHR for one unit”. Up to ${INTAKE_LIMITS.title.max} characters.`}
          className="sm:col-span-2"
        >
          {(control) => (
            <input
              {...control}
              type="text"
              maxLength={INTAKE_LIMITS.title.max}
              value={draft.title}
              onChange={(event) => set('title')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'h-10')}
            />
          )}
        </FormField>

        <FormField
          {...field('description')}
          label="Description"
          required
          hint="What happened, when it started, what you expected, and any error message shown. Do not include patient details."
          className="sm:col-span-2"
        >
          {(control) => (
            <textarea
              {...control}
              rows={5}
              maxLength={INTAKE_LIMITS.description.max}
              value={draft.description}
              onChange={(event) => set('description')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'resize-y py-2 leading-relaxed')}
            />
          )}
        </FormField>

        <FormField {...field('application')} label="Application / system" required>
          {(control) => (
            <SelectControl
              control={control}
              value={draft.application}
              onChange={set('application')}
              placeholder="Select application"
              options={APPLICATIONS}
            />
          )}
        </FormField>

        <FormField
          {...field('module')}
          label="Module"
          hint={draft.application ? 'Choose “Not sure” if you don’t know. An analyst will confirm it.' : 'Select an application first.'}
        >
          {(control) => (
            <SelectControl
              control={control}
              value={draft.module}
              onChange={set('module')}
              placeholder={draft.application ? 'Not sure' : 'Select an application first'}
              options={modules}
              disabled={!draft.application}
            />
          )}
        </FormField>

        <FormField {...field('category')} label="Category" required>
          {(control) => (
            <SelectControl
              control={control}
              value={draft.category}
              onChange={set('category')}
              placeholder="Select category"
              options={TICKET_CATEGORIES}
            />
          )}
        </FormField>
      </FormSection>

      <FormSection
        id="section-impact"
        title="Clinical & Operational Impact"
        description="How the issue affects patient care and day-to-day operations."
      >
        <FormField {...field('impactScope')} label="Impact scope" required hint="How widely the issue is affecting users right now.">
          {(control) => (
            <SelectControl
              control={control}
              value={draft.impactScope}
              onChange={set('impactScope')}
              placeholder="Select scope"
              options={IMPACT_SCOPES}
            />
          )}
        </FormField>

        <div className="sm:col-span-2">
          <ChoiceGroup
            {...field('patientCareImpact')}
            name="patientCareImpact"
            legend="Patient care impact"
            hint="Answer Yes if the issue can delay or affect treatment, results, medication administration or patient identification."
            value={draft.patientCareImpact}
            onChange={set('patientCareImpact')}
            columns="sm:grid-cols-2"
            choices={[
              { value: 'yes', label: 'Yes', description: 'Patient care may be delayed or affected.' },
              { value: 'no', label: 'No', description: 'Operational or administrative impact only.' },
            ]}
          />
        </div>

        <FormField
          {...field('impactDescription')}
          label="Impact description"
          required
          hint="Who or what is affected, and how. For example, “Nurses on 4 West cannot document vital signs”."
          className="sm:col-span-2"
        >
          {(control) => (
            <textarea
              {...control}
              rows={3}
              maxLength={INTAKE_LIMITS.impactDescription.max}
              value={draft.impactDescription}
              onChange={(event) => set('impactDescription')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'resize-y py-2 leading-relaxed')}
            />
          )}
        </FormField>

        <FormField
          {...field('workaround')}
          label="Workaround or downtime procedure"
          hint="Describe any workaround staff are using now, such as paper requisitions or phone read-back. Leave blank if there is none."
          className="sm:col-span-2"
        >
          {(control) => (
            <textarea
              {...control}
              rows={2}
              maxLength={INTAKE_LIMITS.workaround.max}
              value={draft.workaround}
              onChange={(event) => set('workaround')(event.target.value)}
              className={controlClass(Boolean(control['aria-invalid']), 'resize-y py-2 leading-relaxed')}
            />
          )}
        </FormField>
      </FormSection>

      <FormSection
        id="section-priority"
        title="Priority"
        description="Suggest a priority. The support team confirms it during triage."
      >
        <div className="sm:col-span-2">
          <ChoiceGroup
            {...field('priority')}
            name="priority"
            legend="Suggested priority"
            value={draft.priority}
            onChange={set('priority')}
            columns="sm:grid-cols-2"
            choices={TICKET_PRIORITIES.map((priority) => ({
              value: priority,
              label: <PriorityBadge priority={priority} />,
              description: PRIORITY_DEFINITIONS[priority],
            }))}
          />
        </div>
      </FormSection>

      {submitFailure && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {submitFailure}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
        <Link
          to={cancelPath}
          className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-blue-700 px-5 text-sm font-semibold text-white shadow-xs hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-80"
        >
          {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Creating ticket…' : 'Submit ticket'}
        </button>
      </div>
    </form>
  );
}
