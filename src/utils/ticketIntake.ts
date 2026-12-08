import {
  APPLICATIONS,
  APPLICATION_MODULES,
  DEPARTMENTS,
  IMPACT_SCOPES,
  REQUESTER_ROLES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type Application,
  type Department,
  type ImpactScope,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
} from '../types/ticket';
import { createTicketCreatedEvent } from './ticketEvents';

/**
 * Create Ticket intake: the form's draft shape, its validation rules, and the
 * construction of a new ticket. Pure functions, used both by the form (for
 * inline errors) and by the ticket service (which never trusts its caller).
 */

// ---------------------------------------------------------------------------
// Draft (raw form values)
// ---------------------------------------------------------------------------

export interface TicketDraft {
  requesterName: string;
  requesterRole: string;
  /** Role title, required only when requesterRole is "Other". */
  requesterRoleOther: string;
  department: string;
  title: string;
  description: string;
  application: string;
  /** Optional; '' means "not sure" and is confirmed by the analyst at triage. */
  module: string;
  category: string;
  impactScope: string;
  /** 'yes' | 'no' | '' (not yet answered: there is deliberately no default). */
  patientCareImpact: string;
  impactDescription: string;
  workaround: string;
  /** No default: the requester must choose. */
  priority: string;
}

export type DraftField = keyof TicketDraft;

export const EMPTY_DRAFT: TicketDraft = {
  requesterName: '',
  requesterRole: '',
  requesterRoleOther: '',
  department: '',
  title: '',
  description: '',
  application: '',
  module: '',
  category: '',
  impactScope: '',
  patientCareImpact: '',
  impactDescription: '',
  workaround: '',
  priority: '',
};

/** Character limits, shared by the form's maxLength and by validation. */
export const INTAKE_LIMITS = {
  requesterName: { min: 2, max: 80 },
  requesterRoleOther: { min: 2, max: 60 },
  title: { min: 10, max: 120 },
  description: { min: 20, max: 2000 },
  impactDescription: { min: 10, max: 500 },
  workaround: { min: 0, max: 500 },
} as const;

// ---------------------------------------------------------------------------
// Validated input
// ---------------------------------------------------------------------------

export interface NewTicketInput {
  requester: string;
  requesterRole: string;
  department: Department;
  title: string;
  description: string;
  application: Application;
  module: string | null;
  category: TicketCategory;
  priority: TicketPriority;
  impact: {
    scope: ImpactScope;
    patientCareImpact: boolean;
    description: string;
    workaround: string | null;
  };
}

export type DraftErrors = Partial<Record<DraftField, string>>;

export type DraftValidationResult = { ok: true; input: NewTicketInput } | { ok: false; errors: DraftErrors };

/** Fields in the order they appear on the form, so error summaries read top to bottom. */
export const DRAFT_FIELD_ORDER: readonly DraftField[] = [
  'requesterName',
  'requesterRole',
  'requesterRoleOther',
  'department',
  'title',
  'description',
  'application',
  'module',
  'category',
  'impactScope',
  'patientCareImpact',
  'impactDescription',
  'workaround',
  'priority',
];

const includes = <T extends string>(list: readonly T[], value: string): value is T =>
  (list as readonly string[]).includes(value);

/**
 * A deliberately small safeguard for data minimization: it catches obvious
 * patient identifiers (labelled MRNs or dates of birth, SSN-formatted numbers,
 * a labelled patient name). It is not a complete PHI detector; the visible
 * notice and the absence of any patient fields are the primary controls.
 */
const PATIENT_IDENTIFIER_PATTERNS = [
  /\b(?:mrn|medical record (?:number|no\.?|#))\s*[:#]?\s*[a-z]{0,3}\d/i,
  /\b(?:dob|d\.o\.b\.?|date of birth)\s*[:#-]?\s*\d/i,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\bpatient(?:'s)? name\s*[:#-]\s*\S/i,
];

export function containsPatientIdentifier(text: string): boolean {
  return PATIENT_IDENTIFIER_PATTERNS.some((pattern) => pattern.test(text));
}

/** Shown when free text appears to contain a patient identifier. */
export const PATIENT_IDENTIFIER_MESSAGE =
  'Remove patient identifiers such as an MRN, date of birth or patient name. Describe the issue without patient details.';

/** Reads a field as a trimmed string; anything that is not a string counts as empty. */
function text(draft: Record<string, unknown>, field: DraftField): string {
  const value = draft[field];
  return typeof value === 'string' ? value.trim() : '';
}

type LimitedField = keyof typeof INTAKE_LIMITS;

function checkLength(value: string, field: LimitedField, describe: string): string | undefined {
  const { min, max } = INTAKE_LIMITS[field];
  if (value.length < min) return `${describe} must be at least ${min} characters.`;
  if (value.length > max) return `${describe} must be ${max} characters or fewer.`;
  return undefined;
}

/**
 * Validates raw form values. Accepts `unknown` because the service also
 * receives drafts from callers it cannot trust.
 */
export function validateTicketDraft(raw: unknown): DraftValidationResult {
  const draft = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const errors: DraftErrors = {};
  const v = Object.fromEntries(DRAFT_FIELD_ORDER.map((field) => [field, text(draft, field)])) as Record<
    DraftField,
    string
  >;

  // Requester
  if (!v.requesterName) errors.requesterName = 'Enter the requester’s name.';
  else errors.requesterName = checkLength(v.requesterName, 'requesterName', 'Requester name');

  if (!includes(REQUESTER_ROLES, v.requesterRole)) errors.requesterRole = 'Select the requester’s role.';
  else if (v.requesterRole === 'Other') {
    if (!v.requesterRoleOther) errors.requesterRoleOther = 'Enter the requester’s role title.';
    else errors.requesterRoleOther = checkLength(v.requesterRoleOther, 'requesterRoleOther', 'Role title');
  }

  if (!includes(DEPARTMENTS, v.department)) errors.department = 'Select the department reporting the issue.';

  // Issue
  if (!v.title) errors.title = 'Enter a short title that summarizes the issue.';
  else errors.title = checkLength(v.title, 'title', 'Title');

  if (!v.description) errors.description = 'Describe the issue: what happened, when it started and who is affected.';
  else errors.description = checkLength(v.description, 'description', 'Description');

  if (!includes(APPLICATIONS, v.application)) errors.application = 'Select the affected application or system.';
  else if (v.module && !APPLICATION_MODULES[v.application].includes(v.module)) {
    errors.module = `Select a module from the ${v.application} list, or choose “Not sure”.`;
  }

  if (!includes(TICKET_CATEGORIES, v.category)) errors.category = 'Select the category that best fits the issue.';

  // Impact
  if (!includes(IMPACT_SCOPES, v.impactScope)) errors.impactScope = 'Select how widely the issue is affecting users.';
  if (v.patientCareImpact !== 'yes' && v.patientCareImpact !== 'no') {
    errors.patientCareImpact = 'Select whether the issue affects patient care.';
  }
  if (!v.impactDescription) errors.impactDescription = 'Describe the clinical or operational impact.';
  else errors.impactDescription = checkLength(v.impactDescription, 'impactDescription', 'Impact description');
  errors.workaround = checkLength(v.workaround, 'workaround', 'Workaround');

  // Priority
  if (!includes(TICKET_PRIORITIES, v.priority)) errors.priority = 'Select a suggested priority.';

  // Data minimization: no patient identifiers in any free-text field.
  for (const field of ['title', 'description', 'impactDescription', 'workaround'] as const) {
    if (!errors[field] && containsPatientIdentifier(v[field])) errors[field] = PATIENT_IDENTIFIER_MESSAGE;
  }

  const fieldErrors = Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as DraftErrors;
  if (Object.keys(fieldErrors).length > 0) return { ok: false, errors: fieldErrors };

  return {
    ok: true,
    input: {
      requester: v.requesterName,
      requesterRole: v.requesterRole === 'Other' ? v.requesterRoleOther : v.requesterRole,
      department: v.department as Department,
      title: v.title,
      description: v.description,
      application: v.application as Application,
      module: v.module || null,
      category: v.category as TicketCategory,
      priority: v.priority as TicketPriority,
      impact: {
        scope: v.impactScope as ImpactScope,
        patientCareImpact: v.patientCareImpact === 'yes',
        description: v.impactDescription,
        workaround: v.workaround || null,
      },
    },
  };
}

/**
 * The requester fields for a signed-in requester's own ticket, from their
 * account: their name, and their job title as the role (one of the listed
 * roles, or "Other" with the title). The API sets these itself; the form
 * uses the same values to show who is submitting.
 */
export function accountRequesterFields(
  displayName: string,
  jobTitle: string,
): Pick<TicketDraft, 'requesterName' | 'requesterRole' | 'requesterRoleOther'> {
  const listed = includes(REQUESTER_ROLES, jobTitle) && jobTitle !== 'Other';
  return { requesterName: displayName, requesterRole: listed ? jobTitle : 'Other', requesterRoleOther: listed ? '' : jobTitle };
}

// ---------------------------------------------------------------------------
// Ticket IDs and construction
// ---------------------------------------------------------------------------

const TICKET_ID_PATTERN = /^INC-(\d+)$/;
const FIRST_TICKET_NUMBER = 1001;

/** The next incident number after the highest existing one: INC-1024 → INC-1025. */
export function nextTicketId(existingIds: Iterable<string>): string {
  let highest = FIRST_TICKET_NUMBER - 1;
  for (const id of existingIds) {
    const match = TICKET_ID_PATTERN.exec(id);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `INC-${highest + 1}`;
}

/**
 * A newly submitted ticket: status New, unassigned, no investigation or
 * outcome recorded, and a single "Ticket created" event.
 */
export function createNewTicket(input: NewTicketInput, id: string, now: Date): Ticket {
  const timestamp = now.toISOString();
  return {
    id,
    title: input.title,
    description: input.description,
    requester: input.requester,
    requesterRole: input.requesterRole,
    department: input.department,
    application: input.application,
    module: input.module,
    category: input.category,
    priority: input.priority,
    status: 'New',
    impact: { ...input.impact },
    assignedAnalystId: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    troubleshootingNotes: [],
    rootCause: null,
    escalations: [],
    resolutionSummary: null,
    validationPerformed: null,
    resolvedAt: null,
    resolvedBy: null,
    closedAt: null,
    closedBy: null,
    closureNote: null,
    activityTimeline: [createTicketCreatedEvent(id, timestamp, input.requester, input.requesterRole)],
  };
}
