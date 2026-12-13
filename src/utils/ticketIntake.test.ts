import { describe, expect, it } from 'vitest';
import { seedTickets } from '../data/tickets';
import {
  DRAFT_FIELD_ORDER,
  EMPTY_DRAFT,
  containsPatientIdentifier,
  createNewTicket,
  nextTicketId,
  validateTicketDraft,
  type DraftField,
  type TicketDraft,
} from './ticketIntake';
import { VALID_DRAFT } from '../test/fixtures';


const errorsFor = (draft: Partial<TicketDraft>) => {
  const result = validateTicketDraft({ ...VALID_DRAFT, ...draft });
  return result.ok ? {} : result.errors;
};

describe('validateTicketDraft', () => {
  it('accepts a complete draft and normalizes it', () => {
    const result = validateTicketDraft(VALID_DRAFT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input).toMatchObject({
      requester: 'Tafara Madziva', // trimmed
      requesterRole: 'Nurse',
      module: 'Flowsheets / Vital Signs',
      priority: 'High',
      impact: { scope: 'Single Department', patientCareImpact: true, workaround: null },
    });
  });

  it('reports every required field on an empty form, with a clear message for each', () => {
    const result = validateTicketDraft(EMPTY_DRAFT);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const required: DraftField[] = [
      'requesterName',
      'requesterRole',
      'department',
      'title',
      'description',
      'application',
      'category',
      'impactScope',
      'patientCareImpact',
      'impactDescription',
      'priority',
    ];
    expect(Object.keys(result.errors).sort()).toEqual([...required].sort());
    for (const field of required) expect(result.errors[field]).toMatch(/^[A-Z].+\.$/);
  });

  it('treats module and workaround as optional', () => {
    expect(errorsFor({ module: '', workaround: '' })).toEqual({});
    const result = validateTicketDraft({ ...VALID_DRAFT, module: '', workaround: '  Paper charting  ' });
    expect(result.ok && [result.input.module, result.input.impact.workaround]).toEqual([null, 'Paper charting']);
  });

  it('records patient care impact No as false (never defaulted)', () => {
    const result = validateTicketDraft({ ...VALID_DRAFT, patientCareImpact: 'no' });
    expect(result.ok && result.input.impact.patientCareImpact).toBe(false);
    expect(errorsFor({ patientCareImpact: 'maybe' })).toHaveProperty('patientCareImpact');
  });

  it('treats whitespace-only text as missing', () => {
    expect(errorsFor({ requesterName: '   ', title: '\n\t ' })).toMatchObject({
      requesterName: expect.stringMatching(/Enter/),
      title: expect.stringMatching(/Enter/),
    });
  });

  it.each([
    ['requesterName', 'A', /at least 2/],
    ['title', 'Broken', /at least 10/],
    ['title', 'x'.repeat(121), /120 characters or fewer/],
    ['description', 'Not working.', /at least 20/],
    ['impactDescription', 'Slow', /at least 10/],
    ['workaround', 'x'.repeat(501), /500 characters or fewer/],
  ] as [DraftField, string, RegExp][])('enforces length limits: %s = %j', (field, value, message) => {
    expect(errorsFor({ [field]: value })[field]).toMatch(message);
  });

  it('rejects values outside the controlled vocabularies', () => {
    expect(
      Object.keys(
        errorsFor({
          requesterRole: 'Surgeon General',
          department: 'Cardiology',
          application: 'Epic',
          category: 'Misc',
          impactScope: 'Everyone',
          priority: 'Urgent',
        }),
      ).sort(),
    ).toEqual(['application', 'category', 'department', 'impactScope', 'priority', 'requesterRole']);
  });

  it('requires a module from the selected application’s list', () => {
    expect(errorsFor({ application: 'LIS', module: 'Flowsheets / Vital Signs' }).module).toMatch(/LIS list/);
    expect(errorsFor({ application: 'LIS', module: 'Quality Control' })).toEqual({});
  });

  it('asks for a role title only when the role is Other', () => {
    expect(errorsFor({ requesterRole: 'Other' }).requesterRoleOther).toMatch(/role title/);
    const result = validateTicketDraft({ ...VALID_DRAFT, requesterRole: 'Other', requesterRoleOther: 'Unit Secretary' });
    expect(result.ok && result.input.requesterRole).toBe('Unit Secretary');
    expect(errorsFor({ requesterRole: 'Nurse', requesterRoleOther: '' })).toEqual({});
  });

  it('never trusts its input shape', () => {
    for (const raw of [null, undefined, 42, 'text', [], { title: 7, priority: ['High'] }]) {
      expect(validateTicketDraft(raw).ok).toBe(false);
    }
  });

  it('lists fields in form order for the error summary', () => {
    expect(DRAFT_FIELD_ORDER).toHaveLength(Object.keys(EMPTY_DRAFT).length);
    expect(new Set(DRAFT_FIELD_ORDER)).toEqual(new Set(Object.keys(EMPTY_DRAFT)));
  });
});

describe('patient identifier safeguard', () => {
  it.each([
    'Patient MRN 00482913 cannot see results',
    'mrn: A1234567',
    'Medical record number #5521',
    'DOB 03/14/1962',
    'date of birth: 1962-03-14',
    'SSN 123-45-6789 shown on screen',
    "Patient name: John Example",
  ])('flags %j', (text) => {
    expect(containsPatientIdentifier(text)).toBe(true);
    expect(errorsFor({ description: `${text} — results missing from the EHR results view.` }).description).toMatch(
      /patient identifiers/,
    );
  });

  it.each([
    'Results for accession 26-HEM-041873 are not visible',
    'The registration screen asks for date of birth but rejects valid dates',
    'MRN merge queue is backed up',
    'Phone read-back to 555-0142',
  ])('does not flag ordinary support text: %j', (text) => {
    expect(containsPatientIdentifier(text)).toBe(false);
  });

  it('accepts every seeded ticket’s free text (no false positives on realistic content)', () => {
    for (const t of seedTickets) {
      for (const text of [t.title, t.description, t.impact.description, t.impact.workaround ?? '']) {
        expect(containsPatientIdentifier(text), `${t.id}: ${text}`).toBe(false);
      }
    }
  });
});

describe('nextTicketId', () => {
  it('follows the highest existing incident number', () => {
    expect(nextTicketId(seedTickets.map((t) => t.id))).toBe('INC-1025');
    expect(nextTicketId(['INC-1001', 'INC-1030', 'INC-1002'])).toBe('INC-1031');
  });

  it('ignores malformed ids and starts at INC-1001 for an empty set', () => {
    expect(nextTicketId([])).toBe('INC-1001');
    expect(nextTicketId(['INC-ABC', 'REQ-9999', 'inc-5000'])).toBe('INC-1001');
  });

  it('never returns an id that already exists', () => {
    const ids = ['INC-1001', 'INC-1003', 'INC-1002'];
    expect(ids).not.toContain(nextTicketId(ids));
  });
});

describe('createNewTicket', () => {
  const result = validateTicketDraft(VALID_DRAFT);
  if (!result.ok) throw new Error('fixture invalid');
  const now = new Date('2026-12-05T16:42:00Z');
  const ticket = createNewTicket(result.input, 'INC-1025', now);

  it('starts New, unassigned, with created and updated set to the current time', () => {
    expect(ticket).toMatchObject({
      id: 'INC-1025',
      status: 'New',
      assignedAnalystId: null,
      createdAt: '2026-12-05T16:42:00.000Z',
      updatedAt: '2026-12-05T16:42:00.000Z',
    });
  });

  it('has no investigation or outcome recorded', () => {
    expect(ticket).toMatchObject({
      troubleshootingNotes: [],
      escalations: [],
      rootCause: null,
      resolutionSummary: null,
      validationPerformed: null,
      resolvedAt: null,
      resolvedBy: null,
      closedAt: null,
      closedBy: null,
    });
  });

  it('records a single "Ticket created" event naming the requester and status New', () => {
    expect(ticket.activityTimeline).toEqual([
      {
        id: 'INC-1025-E01',
        timestamp: '2026-12-05T16:42:00.000Z',
        type: 'created',
        actor: 'Tafara Madziva',
        message: 'Ticket submitted by Tafara Madziva (Nurse) with status New',
        change: { from: null, to: 'New' },
      },
    ]);
  });
});
