/**
 * ResolveDesk ticket domain model.
 *
 * Controlled vocabularies are declared once as `as const` arrays so the same
 * values can drive TypeScript types, form options (Create Ticket), and filter
 * options (Ticket List) in later stages.
 *
 * Conventions:
 * - Timestamps are ISO 8601 strings with an explicit UTC offset.
 * - Live relationships (current assignment) reference the analyst directory by id.
 * - Audit-style records (notes, escalations, timeline events, resolved/closed by)
 *   store a display-name snapshot, as an audit log would.
 * - Workflow fields that are not yet reached are `null` (or an empty array),
 *   never omitted, so persisted records always share one shape.
 */

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/** New → Open → In Progress → Pending → Resolved → Closed, plus Escalated. */
export const TICKET_STATUSES = [
  'New',
  'Open',
  'In Progress',
  'Pending',
  'Escalated',
  'Resolved',
  'Closed',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Statuses that still require analyst work (the active support queue). */
export const ACTIVE_STATUSES = [
  'New',
  'Open',
  'In Progress',
  'Pending',
  'Escalated',
] as const satisfies readonly TicketStatus[];

/** Statuses for tickets whose fix has been documented and validated. */
export const RESOLVED_STATUSES = ['Resolved', 'Closed'] as const satisfies readonly TicketStatus[];

// ---------------------------------------------------------------------------
// Triage
// ---------------------------------------------------------------------------

/** Ordered from most to least urgent. */
export const TICKET_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const PRIORITY_DEFINITIONS: Record<TicketPriority, string> = {
  Critical:
    'Major patient-care or organization-wide system disruption requiring immediate attention.',
  High: 'Significant clinical or operational impact affecting multiple users or an important workflow.',
  Medium: 'Issue affects normal workflow but a workaround may exist.',
  Low: 'Minor issue, request, enhancement, or limited operational impact.',
};

export const TICKET_CATEGORIES = [
  'EHR Application',
  'LIS',
  'Interface / HL7',
  'Access / Security',
  'Clinical Workflow',
  'Configuration',
  'Patient Identity',
  'Reporting',
  'Hardware / Peripheral',
  'Enhancement Request',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

/** Affected application or functional area. Generic, vendor-neutral terms. */
export const APPLICATIONS = [
  'EHR',
  'LIS',
  'Laboratory Results',
  'Orders',
  'Patient Registration',
  'Clinical Documentation',
  'Interface Engine',
  'User Access',
  'Reporting',
  'Radiology',
  'Pharmacy',
] as const;
export type Application = (typeof APPLICATIONS)[number];

export const DEPARTMENTS = [
  'Emergency Department',
  'Laboratory',
  'Nursing',
  'Hospital Medicine',
  'Outpatient Clinic',
  'Registration',
  'Pharmacy',
  'Radiology',
  'Health Information Management',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

/** How far the issue reaches, from one person to the whole organization. */
export const IMPACT_SCOPES = [
  'Single User',
  'Multiple Users',
  'Single Department',
  'Multiple Departments',
  'Organization-wide',
] as const;
export type ImpactScope = (typeof IMPACT_SCOPES)[number];

/**
 * Functional areas within each application, offered as a filtered list on the
 * Create Ticket form. Generic, vendor-neutral names. Every seeded ticket's
 * module appears under its application (enforced by the dataset tests).
 */
export const APPLICATION_MODULES: Record<Application, readonly string[]> = {
  EHR: [
    'ED Tracking Board',
    'Patient Lists / Census',
    'Results Review',
    'Problem List / Allergies',
    'Clinical Inbox / Messaging',
    'Printing / Device Setup',
  ],
  LIS: [
    'Specimen Receiving / Accessioning',
    'Specimen Labeling / Print Queues',
    'Test Build / Reference Ranges',
    'Auto-Verification Rules',
    'Instrument Interfaces',
    'Quality Control',
    'User Security / Role Provisioning',
  ],
  'Laboratory Results': [
    'Result Display / Cumulative View',
    'Critical Result Notification',
    'Microbiology Result Reporting',
    'Pathology Report Routing (MDM)',
  ],
  Orders: ['Laboratory Order Entry', 'Laboratory Order Catalog', 'Imaging Order Entry', 'Order Sets', 'Order Routing / Requisitions'],
  'Patient Registration': [
    'Admission / Discharge / Transfer (ADT)',
    'Scheduling / Check-In',
    'Real-Time Eligibility Verification',
    'Enterprise Master Patient Index (EMPI)',
    'Wristband / Label Printing',
  ],
  'Clinical Documentation': [
    'Nursing Admission Assessment',
    'Flowsheets / Vital Signs',
    'Provider Notes / Electronic Signature',
    'Discharge Documentation',
    'Document Imaging / Indexing',
  ],
  'Interface Engine': [
    'ADT Feed (ADT^A01–A08)',
    'Inbound Orders Interface (ORM^O01)',
    'Outbound Results Interface (ORU^R01)',
    'Outbound Lab Results Channel (LIS → EHR)',
    'Interface Error Queue / Monitoring',
  ],
  'User Access': [
    'Account Provisioning / Deprovisioning',
    'Password Reset / Account Lockout',
    'Single Sign-On',
    'EHR Role-Based Security',
    'Provider Access Requests',
  ],
  Reporting: ['Operational Dashboards', 'Laboratory Turnaround Time Report', 'Scheduled Report Delivery', 'Ad Hoc Report Request'],
  Radiology: ['Radiology Worklists', 'Imaging Order Interface (ORM)', 'Imaging Results Reporting', 'Image Viewer Access'],
  Pharmacy: [
    'Pharmacy Verification Queue',
    'Formulary / Medication Order Catalog',
    'Medication Order Interface (RDE)',
    'Barcode Medication Administration (BCMA)',
    'Automated Dispensing Cabinet Interface',
  ],
};

export interface TicketImpact {
  scope: ImpactScope;
  /** True when the issue can delay or affect direct patient care. */
  patientCareImpact: boolean;
  /** Clinical / operational impact as described at intake or triage. */
  description: string;
  /** Interim workaround or downtime procedure in use, if any. */
  workaround: string | null;
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

/**
 * Requester roles offered at intake. Seeded tickets carry more specific job
 * titles (e.g. "ED Charge Nurse"), so `Ticket.requesterRole` stays free text;
 * choosing "Other" on the form asks the requester for their role title.
 */
export const REQUESTER_ROLES = [
  'Nurse',
  'Physician',
  'Laboratory Technologist',
  'Registration Specialist',
  'Pharmacist',
  'Radiology Technologist',
  'Health Information Management',
  'Clinical Support Staff',
  'IT Support',
  'Other',
] as const;
export type RequesterRole = (typeof REQUESTER_ROLES)[number];

export const ANALYST_ROLES = [
  'EHR Analyst',
  'LIS Analyst',
  'Clinical Applications Analyst',
  'Interface Analyst',
  'Senior Application Analyst',
] as const;
export type AnalystRole = (typeof ANALYST_ROLES)[number];

export interface Analyst {
  id: string;
  name: string;
  role: AnalystRole;
}

// ---------------------------------------------------------------------------
// Investigation, escalation, and audit trail
// ---------------------------------------------------------------------------

/** A chronological troubleshooting / investigation entry. */
export interface TroubleshootingNote {
  id: string;
  createdAt: string;
  author: string;
  /** Short action label, e.g. "Interface queue reviewed". */
  title: string;
  /** Finding or action detail. */
  detail: string;
}

export const ESCALATION_DESTINATIONS = [
  'Senior Application Analyst',
  'Interface Team',
  'Infrastructure Team',
  'Security Team',
  'Vendor Support',
  'Database Team',
] as const;
export type EscalationDestination = (typeof ESCALATION_DESTINATIONS)[number];

export interface EscalationRecord {
  id: string;
  destination: EscalationDestination;
  reason: string;
  notes: string;
  escalatedAt: string;
  escalatedBy: string;
  /** Reference number issued by the receiving team or vendor, if any. */
  externalReference: string | null;
}

export const ACTIVITY_EVENT_TYPES = [
  'created',
  'assigned',
  'status_changed',
  'priority_changed',
  'note_added',
  'escalated',
  'resolution_added',
  'validation_completed',
  'resolved',
  'closed',
] as const;
export type ActivityEventType = (typeof ACTIVITY_EVENT_TYPES)[number];

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type: ActivityEventType;
  /** Display name of the person (or "System") who performed the action. */
  actor: string;
  message: string;
  /** Previous and new values for status, priority, or assignment changes. */
  change: { from: string | null; to: string } | null;
}

// ---------------------------------------------------------------------------
// Ticket
// ---------------------------------------------------------------------------

export interface Ticket {
  /** Human-readable incident number, e.g. "INC-1001". */
  id: string;
  title: string;
  description: string;

  requester: string;
  requesterRole: string;
  department: Department;

  application: Application;
  /** Functional area, or null when the requester was unsure (confirmed at triage). */
  module: string | null;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  impact: TicketImpact;

  /** References `Analyst.id`; null while the ticket is unassigned. */
  assignedAnalystId: string | null;

  createdAt: string;
  updatedAt: string;

  troubleshootingNotes: TroubleshootingNote[];
  /** Confirmed cause, documented at resolution (null until then). */
  rootCause: string | null;
  /** Escalation history, oldest first. */
  escalations: EscalationRecord[];

  /** Corrective action performed, documented at resolution. */
  resolutionSummary: string | null;
  /** How correct system behavior was verified; required before a ticket can be Resolved. */
  validationPerformed: string | null;
  resolvedAt: string | null;
  /** Analyst who resolved the ticket; may differ from the assigned analyst, who keeps ownership. */
  resolvedBy: string | null;

  closedAt: string | null;
  closedBy: string | null;
  /** Closure review comment, recorded when the ticket is closed. */
  closureNote: string | null;

  /** Every significant action, oldest first. */
  activityTimeline: ActivityEvent[];
}
