import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import { TICKET_PRIORITIES, TICKET_STATUSES, type Ticket, type TicketStatus } from '../types/ticket';
import { parseTicketRecord } from './ticketSchema';
import { containsPatientIdentifier } from './ticketIntake';
import {
  STATUS_LIFECYCLE,
  addInvestigationNote,
  assignTicket,
  changeTicketPriority,
  changeTicketStatus,
  closeTicket,
  escalateTicket,
  getActionAvailability,
  latestEventId,
  resolveTicket,
  resumeInvestigation,
  transitionWorkflow,
  validationGuidanceFor,
  ACTION_LIMITS,
  type ActionContext,
  type ActionResult,
} from './ticketWorkflow';

const ctx: ActionContext = {
  actor: analysts.find((a) => a.id === 'AN-105')!,
  analysts,
  now: new Date('2026-12-05T17:00:00Z'),
};
const NOW_ISO = '2026-12-05T17:00:00.000Z';

const byId = (id: string) => seedTickets.find((t) => t.id === id)!;
const first = (status: TicketStatus) => seedTickets.find((t) => t.status === status)!;
const NEW = byId('INC-1019'); // New, unassigned
const OPEN = first('Open');
const IN_PROGRESS = byId('INC-1013');
const PENDING = byId('INC-1009');
const ESCALATED = byId('INC-1011');
const RESOLVED = byId('INC-1012');
const CLOSED = byId('INC-1001');

const REASON = 'Beginning investigation of the reported workflow issue.';

function ok(result: ActionResult): Ticket {
  if (!result.ok) throw new Error(`expected success: ${JSON.stringify(result.errors)}`);
  // Every successful action yields a ticket that passes stored-record validation.
  expect(parseTicketRecord(JSON.parse(JSON.stringify(result.ticket)), analysts)).toEqual(result.ticket);
  return result.ticket;
}
function errors(result: ActionResult) {
  if (result.ok) throw new Error('expected failure');
  return result.errors;
}
/** A New ticket that has been assigned, ready for status changes. */
const assignedNew = () => ok(assignTicket(NEW, { analystId: 'AN-101' }, ctx));

describe('status lifecycle', () => {
  it('never lets Change Status reach Resolved, Closed, Escalated or New', () => {
    for (const from of TICKET_STATUSES) {
      for (const to of ['Resolved', 'Closed', 'Escalated', 'New'] as const) {
        expect(transitionWorkflow(from, to)).not.toBe('status');
      }
    }
  });

  it('leaves resolution, closure and escalation to their own workflows', () => {
    expect(transitionWorkflow('In Progress', 'Resolved')).toBe('resolution');
    expect(transitionWorkflow('Resolved', 'Closed')).toBe('closure');
    expect(transitionWorkflow('In Progress', 'Escalated')).toBe('escalation');
    expect(transitionWorkflow('New', 'Closed')).toBeNull();
    expect(transitionWorkflow('Open', 'Resolved')).toBeNull();
    expect(transitionWorkflow('Pending', 'Closed')).toBeNull();
    expect(STATUS_LIFECYCLE.Closed).toEqual({});
  });

  it('accounts for every transition recorded in the seeded history', () => {
    for (const t of seedTickets) {
      const statusEvents = t.activityTimeline.filter((e) => e.type !== 'created' && e.change && TICKET_STATUSES.includes(e.change.to as TicketStatus));
      for (const e of statusEvents) {
        expect(transitionWorkflow(e.change!.from as TicketStatus, e.change!.to as TicketStatus), `${t.id} ${e.message}`).not.toBeNull();
      }
    }
  });
});

describe('getActionAvailability', () => {
  it.each([
    ['Closed', CLOSED, 'This ticket is closed and is read-only.', 'This ticket is closed and is read-only.', false],
    ['Resolved', RESOLVED, 'Resolved — awaiting closure review. Only closure is available.', 'This ticket is already resolved and is awaiting closure review.', true],
  ])('%s tickets are locked (Resolved: closure only)', (_, ticket, message, resolveReason, close) => {
    expect(getActionAvailability(ticket)).toEqual({
      readOnlyMessage: message,
      assign: false,
      changePriority: false,
      addNote: false,
      statusOptions: [],
      statusUnavailableReason: null,
      escalate: false,
      escalateUnavailableReason: null,
      resume: false,
      resolve: false,
      resolveUnavailableReason: resolveReason,
      close,
    });
  });

  it('keeps Escalated tickets at Escalated but allows notes, priority and reassignment', () => {
    expect(getActionAvailability(ESCALATED)).toMatchObject({
      readOnlyMessage: null,
      assign: true,
      changePriority: true,
      addNote: true,
      statusOptions: [],
      statusUnavailableReason:
        'Status stays Escalated while the escalation is open. Resume investigation to return it to In Progress.',
      escalate: false,
      escalateUnavailableReason:
        'This ticket is already escalated to Vendor Support. Resume investigation before escalating it again.',
      resume: true,
    });
  });

  it('requires an owner before the status can change or the ticket can be escalated', () => {
    expect(getActionAvailability(NEW)).toEqual({
      readOnlyMessage: null,
      assign: true,
      changePriority: true,
      addNote: true,
      statusOptions: [],
      statusUnavailableReason: 'Assign the ticket before changing its status or escalating it.',
      escalate: false,
      escalateUnavailableReason: 'Assign the ticket before changing its status or escalating it.',
      resume: false,
      resolve: false,
      resolveUnavailableReason: 'Assign the ticket and move it to In Progress before resolving it.',
      close: false,
    });
  });

  it.each([
    ['Open', OPEN],
    ['In Progress', IN_PROGRESS],
    ['Pending', PENDING],
  ])('allows escalation (and not resumption) from %s', (_, ticket) => {
    expect(getActionAvailability(ticket)).toMatchObject({ escalate: true, escalateUnavailableReason: null, resume: false });
  });

  it('does not offer escalation for an assigned ticket that is still New', () => {
    // Assigning normally opens the ticket; the rule still holds on its own.
    expect(getActionAvailability({ ...NEW, assignedAnalystId: 'AN-101' })).toMatchObject({
      escalate: false,
      escalateUnavailableReason: 'A New ticket cannot be escalated.',
    });
  });

  it.each([
    ['New (assigned)', assignedNew, ['Open']],
    ['Open', () => OPEN, ['In Progress', 'Pending']],
    ['In Progress', () => IN_PROGRESS, ['Open', 'Pending']],
    ['Pending', () => PENDING, ['Open', 'In Progress']],
  ] as const)('offers the allowed statuses for %s', (_, ticket, options) => {
    expect(getActionAvailability(ticket()).statusOptions).toEqual(options);
  });
});

describe('assignTicket', () => {
  it('assigns an unassigned ticket and records who, to whom, and when', () => {
    const before = JSON.stringify(NEW);
    const ticket = ok(assignTicket(NEW, { analystId: 'AN-101' }, ctx));
    expect(ticket.assignedAnalystId).toBe('AN-101');
    expect(ticket.status).toBe('New'); // assignment does not change status
    expect(ticket.updatedAt).toBe(NOW_ISO);
    expect(ticket.activityTimeline.at(-1)).toEqual({
      id: 'INC-1019-E02',
      timestamp: NOW_ISO,
      type: 'assigned',
      actor: 'Tadiwa Chimukoko',
      message: 'Assigned to Rutendo Moyo (LIS Analyst)',
      change: { from: null, to: 'Rutendo Moyo' },
    });
    expect(JSON.stringify(NEW)).toBe(before); // the input is never mutated
  });

  it('reassigns, keeping the previous assignment in the history', () => {
    const ticket = ok(assignTicket(IN_PROGRESS, { analystId: 'AN-106', reason: 'Covering while Tendai is on leave.' }, ctx));
    const previous = analysts.find((a) => a.id === IN_PROGRESS.assignedAnalystId)!.name;
    expect(ticket.activityTimeline.at(-1)).toMatchObject({
      message: `Reassigned from ${previous} to Simbarashe Dube (EHR Analyst) — Covering while Tendai is on leave.`,
      change: { from: previous, to: 'Simbarashe Dube' },
    });
    expect(ticket.activityTimeline.slice(0, -1)).toEqual(IN_PROGRESS.activityTimeline);
  });

  it('rejects an unknown analyst, the current analyst, and read-only tickets', () => {
    expect(errors(assignTicket(NEW, { analystId: 'AN-999' }, ctx)).analystId).toMatch(/Select an analyst/);
    expect(errors(assignTicket(NEW, {}, ctx)).analystId).toBeDefined();
    expect(errors(assignTicket(IN_PROGRESS, { analystId: IN_PROGRESS.assignedAnalystId }, ctx)).analystId).toMatch(
      /already assigned/,
    );
    expect(errors(assignTicket(CLOSED, { analystId: 'AN-101' }, ctx)).form).toBe('This ticket is closed and is read-only.');
    expect(errors(assignTicket(RESOLVED, { analystId: 'AN-101' }, ctx)).form).toMatch(/^Resolved — awaiting closure review/);
  });

  it('allows reassigning an escalated ticket without touching the escalation', () => {
    const ticket = ok(assignTicket(ESCALATED, { analystId: 'AN-105' }, ctx));
    expect(ticket.status).toBe('Escalated');
    expect(ticket.escalations).toEqual(ESCALATED.escalations);
  });
});

describe('changeTicketStatus', () => {
  it.each([
    ['New', 'Open', assignedNew],
    ['Open', 'In Progress', () => OPEN],
    ['Open', 'Pending', () => OPEN],
    ['In Progress', 'Pending', () => IN_PROGRESS],
    ['In Progress', 'Open', () => IN_PROGRESS],
    ['Pending', 'In Progress', () => PENDING],
    ['Pending', 'Open', () => PENDING],
  ] as const)('%s → %s with a reason', (from, to, ticket) => {
    const updated = ok(changeTicketStatus(ticket(), { status: to, reason: REASON }, ctx));
    expect(updated.status).toBe(to);
    expect(updated.activityTimeline.at(-1)).toMatchObject({
      type: 'status_changed',
      actor: 'Tadiwa Chimukoko',
      timestamp: NOW_ISO,
      message: `Status changed from ${from} to ${to} — ${REASON}`,
      change: { from, to },
    });
  });

  it.each([
    ['New', 'In Progress', assignedNew],
    ['New', 'Closed', assignedNew],
    ['Open', 'Resolved', () => OPEN],
    ['Pending', 'Closed', () => PENDING],
    ['In Progress', 'Resolved', () => IN_PROGRESS],
    ['In Progress', 'Escalated', () => IN_PROGRESS],
    ['In Progress', 'New', () => IN_PROGRESS],
    ['Open', 'Open', () => OPEN],
    ['Open', 'Archived', () => OPEN],
  ] as const)('rejects %s → %s and leaves the ticket unchanged', (_, to, ticket) => {
    const original = ticket();
    const before = JSON.stringify(original);
    expect(errors(changeTicketStatus(original, { status: to, reason: REASON }, ctx)).status).toBeDefined();
    expect(JSON.stringify(original)).toBe(before);
  });

  it('requires a meaningful reason', () => {
    expect(errors(changeTicketStatus(OPEN, { status: 'In Progress', reason: '' }, ctx)).reason).toMatch(/Explain why/);
    expect(errors(changeTicketStatus(OPEN, { status: 'In Progress', reason: '   ' }, ctx)).reason).toMatch(/Explain why/);
    expect(errors(changeTicketStatus(OPEN, { status: 'In Progress', reason: 'Started' }, ctx)).reason).toMatch(/at least 10/);
    expect(errors(changeTicketStatus(OPEN, { status: 'In Progress', reason: 'x'.repeat(501) }, ctx)).reason).toMatch(/500/);
  });

  it('is unavailable for unassigned, escalated, resolved and closed tickets', () => {
    expect(errors(changeTicketStatus(NEW, { status: 'Open', reason: REASON }, ctx)).form).toMatch(/Assign the ticket/);
    expect(errors(changeTicketStatus(ESCALATED, { status: 'In Progress', reason: REASON }, ctx)).form).toMatch(/Escalated/);
    expect(errors(changeTicketStatus(RESOLVED, { status: 'Closed', reason: REASON }, ctx)).form).toMatch(/Only closure is available/);
    expect(errors(changeTicketStatus(CLOSED, { status: 'Open', reason: REASON }, ctx)).form).toMatch(/read-only/);
  });

  it('keeps both events when a ticket goes to Pending and back', () => {
    const pending = ok(changeTicketStatus(IN_PROGRESS, { status: 'Pending', reason: 'Waiting for the vendor to confirm the fix.' }, ctx));
    const resumed = ok(changeTicketStatus(pending, { status: 'In Progress', reason: 'Vendor confirmed; resuming investigation.' }, ctx));
    const changes = resumed.activityTimeline.slice(-2).map((e) => e.change);
    expect(changes).toEqual([
      { from: 'In Progress', to: 'Pending' },
      { from: 'Pending', to: 'In Progress' },
    ]);
    expect(new Set(resumed.activityTimeline.map((e) => e.id)).size).toBe(resumed.activityTimeline.length);
  });
});

describe('changeTicketPriority', () => {
  const pairs = TICKET_PRIORITIES.flatMap((from) => TICKET_PRIORITIES.filter((to) => to !== from).map((to) => [from, to] as const));
  it.each(pairs)('%s → %s', (from, to) => {
    const ticket = { ...OPEN, priority: from };
    const updated = ok(
      changeTicketPriority({ ...ticket, activityTimeline: OPEN.activityTimeline }, { priority: to, reason: 'Impact confirmed across the department.' }, ctx),
    );
    expect(updated.priority).toBe(to);
    expect(updated.activityTimeline.at(-1)).toMatchObject({
      type: 'priority_changed',
      change: { from, to },
      message: `Priority changed from ${from} to ${to} — Impact confirmed across the department.`,
      actor: 'Tadiwa Chimukoko',
    });
  });

  it('rejects the same priority, an unknown priority, a missing reason, and read-only tickets', () => {
    expect(errors(changeTicketPriority(OPEN, { priority: OPEN.priority, reason: REASON }, ctx)).priority).toMatch(/already/);
    expect(errors(changeTicketPriority(OPEN, { priority: 'Urgent', reason: REASON }, ctx)).priority).toMatch(/Select/);
    expect(errors(changeTicketPriority(OPEN, { priority: 'Low' }, ctx)).reason).toMatch(/Explain why/);
    expect(errors(changeTicketPriority(CLOSED, { priority: 'Low', reason: REASON }, ctx)).form).toMatch(/closed/);
  });

  it('allows a priority change on an escalated ticket', () => {
    const target = ESCALATED.priority === 'Critical' ? 'High' : 'Critical';
    expect(ok(changeTicketPriority(ESCALATED, { priority: target, reason: REASON }, ctx)).status).toBe('Escalated');
  });
});

describe('addInvestigationNote', () => {
  const NOTE = {
    title: 'Interface queue reviewed',
    details: 'Outbound ORU message located in failed status. Destination connection review required.',
  };

  it('adds the note and a timeline event, by the current analyst, now', () => {
    const ticket = ok(addInvestigationNote(IN_PROGRESS, NOTE, ctx));
    const note = ticket.troubleshootingNotes.at(-1)!;
    expect(note).toEqual({
      id: `INC-1013-N0${IN_PROGRESS.troubleshootingNotes.length + 1}`,
      createdAt: NOW_ISO,
      author: 'Tadiwa Chimukoko',
      title: NOTE.title,
      detail: NOTE.details,
    });
    expect(ticket.activityTimeline.at(-1)).toMatchObject({
      type: 'note_added',
      actor: 'Tadiwa Chimukoko',
      message: 'Troubleshooting note added: Interface queue reviewed',
    });
    expect(ticket.updatedAt).toBe(NOW_ISO);
    expect(ticket.status).toBe(IN_PROGRESS.status);
  });

  it('validates title and details', () => {
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, title: '' }, ctx)).title).toMatch(/Enter a short title/);
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, details: '' }, ctx)).details).toMatch(/Describe what was checked/);
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, title: 'Chk' }, ctx)).title).toMatch(/at least 5/);
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, title: 'x'.repeat(101) }, ctx)).title).toMatch(/100/);
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, details: 'Too short' }, ctx)).details).toMatch(/at least 15/);
    expect(errors(addInvestigationNote(OPEN, { ...NOTE, details: 'x'.repeat(2001) }, ctx)).details).toMatch(/2000/);
  });

  it('rejects patient identifiers using the shared safeguard', () => {
    expect(
      errors(addInvestigationNote(OPEN, { ...NOTE, details: 'Checked the chart for MRN 00482913 and the result is missing.' }, ctx)).details,
    ).toMatch(/patient identifiers/);
  });

  it('is unavailable on read-only tickets but allowed while escalated or new', () => {
    expect(errors(addInvestigationNote(CLOSED, NOTE, ctx)).form).toMatch(/closed/);
    expect(ok(addInvestigationNote(ESCALATED, NOTE, ctx)).status).toBe('Escalated');
    expect(ok(addInvestigationNote(NEW, NOTE, ctx)).status).toBe('New');
  });
});

describe('timestamps and ids', () => {
  it('never records an action earlier than the latest event (device clock behind)', () => {
    const early = { ...ctx, now: new Date('2020-01-01T00:00:00Z') };
    const ticket = ok(addInvestigationNote(IN_PROGRESS, { title: 'Workflow reproduced', details: 'Reproduced in the test environment.' }, early));
    expect(Date.parse(ticket.updatedAt)).toBe(Date.parse(IN_PROGRESS.updatedAt));
  });

  it('continues the event sequence without reusing ids', () => {
    let ticket = IN_PROGRESS;
    for (let i = 0; i < 3; i++) {
      ticket = ok(addInvestigationNote(ticket, { title: `Check number ${i + 1}`, details: 'Reviewed the configuration and logs.' }, ctx));
    }
    const ids = ticket.activityTimeline.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.at(-1)).toBe(`INC-1013-E${String(IN_PROGRESS.activityTimeline.length + 3).padStart(2, '0')}`);
  });
});

describe('error wording', () => {
  it('uses the right article for each status', () => {
    const open = seedTickets.find((t) => t.status === 'Open')!;
    expect(errors(changeTicketStatus(open, { status: 'Resolved', reason: REASON }, ctx)).status).toBe(
      'An Open ticket cannot be moved to Resolved with Change Status.',
    );
    const pending = seedTickets.find((t) => t.status === 'Pending')!;
    expect(errors(changeTicketStatus(pending, { status: 'Closed', reason: REASON }, ctx)).status).toBe(
      'A Pending ticket cannot be moved to Closed with Change Status.',
    );
  });
});

// ---------------------------------------------------------------------------
// Escalation
// ---------------------------------------------------------------------------

const ESCALATION = {
  destination: 'Interface Team',
  reason: 'Outbound ORU messages fail after application-level troubleshooting. Interface review is required.',
  notes: 'Confirmed the result is final in the LIS and the outbound message was generated. Delivery to the EHR fails; interface engine review is requested.',
  reference: '  CHG-40021 ',
};
const RESUME_REASON = 'Interface Team corrected the outbound route. Resuming queue recovery and result validation.';
const resumeInput = (ticket: Ticket, reason = RESUME_REASON) => ({ escalationId: ticket.escalations.at(-1)!.id, reason });

describe('escalateTicket', () => {
  it.each([
    ['Open', OPEN],
    ['In Progress', IN_PROGRESS],
    ['Pending', PENDING],
  ])('escalates %s → Escalated, recording the escalation and keeping the owner', (from, original) => {
    const before = JSON.stringify(original);
    const ticket = ok(escalateTicket(original, ESCALATION, ctx));
    const n = original.activityTimeline.length;

    expect(ticket.status).toBe('Escalated');
    expect(ticket.assignedAnalystId).toBe(original.assignedAnalystId);
    expect(ticket.updatedAt).toBe(NOW_ISO);
    expect(ticket.escalations).toEqual([
      ...original.escalations,
      {
        id: `${original.id}-X${String(original.escalations.length + 1).padStart(2, '0')}`,
        destination: 'Interface Team',
        reason: ESCALATION.reason,
        notes: ESCALATION.notes,
        escalatedAt: NOW_ISO,
        escalatedBy: 'Tadiwa Chimukoko',
        externalReference: 'CHG-40021',
      },
    ]);
    expect(ticket.activityTimeline.slice(n)).toEqual([
      {
        id: `${original.id}-E${String(n + 1).padStart(2, '0')}`,
        timestamp: NOW_ISO,
        type: 'escalated',
        actor: 'Tadiwa Chimukoko',
        message: `Escalated to Interface Team (reference CHG-40021) — ${ESCALATION.reason}`,
        change: null,
      },
      {
        id: `${original.id}-E${String(n + 2).padStart(2, '0')}`,
        timestamp: NOW_ISO,
        type: 'status_changed',
        actor: 'Tadiwa Chimukoko',
        message: `Status changed from ${from} to Escalated`,
        change: { from, to: 'Escalated' },
      },
    ]);
    expect(ticket.activityTimeline.slice(0, n)).toEqual(original.activityTimeline);
    expect(JSON.stringify(original)).toBe(before); // input untouched
  });

  it('treats the reference as optional', () => {
    const ticket = ok(escalateTicket(IN_PROGRESS, { ...ESCALATION, reference: '   ' }, ctx));
    expect(ticket.escalations.at(-1)!.externalReference).toBeNull();
    expect(ticket.activityTimeline.at(-2)!.message).toBe(`Escalated to Interface Team — ${ESCALATION.reason}`);
    expect(ok(escalateTicket(IN_PROGRESS, { ...ESCALATION, reference: undefined }, ctx)).escalations.at(-1)!.externalReference).toBeNull();
  });

  it.each([
    ['New', NEW, 'Assign the ticket before changing its status or escalating it.'],
    ['Resolved', RESOLVED, 'Resolved — awaiting closure review. Only closure is available.'],
    ['Closed', CLOSED, 'This ticket is closed and is read-only.'],
    ['Escalated', ESCALATED, 'This ticket is already escalated to Vendor Support. Resume investigation before escalating it again.'],
  ])('cannot escalate a %s ticket', (_, ticket, message) => {
    expect(errors(escalateTicket(ticket, ESCALATION, ctx))).toEqual({ form: message });
  });

  it('requires an assigned analyst', () => {
    expect(errors(escalateTicket({ ...OPEN, assignedAnalystId: null }, ESCALATION, ctx))).toEqual({
      form: 'Assign the ticket before changing its status or escalating it.',
    });
  });

  it('requires a destination from the controlled vocabulary', () => {
    for (const destination of ['', 'Help Desk', 'interface team', 42, null]) {
      expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, destination }, ctx))).toEqual({
        destination: 'Select where the ticket is being escalated.',
      });
    }
  });

  it('requires a meaningful reason (10–500 characters)', () => {
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, reason: '  ' }, ctx)).reason).toBe('Explain why escalation is needed.');
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, reason: 'Help pls' }, ctx)).reason).toBe('Reason must be at least 10 characters.');
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, reason: 'x'.repeat(501) }, ctx)).reason).toBe('Reason must be 500 characters or fewer.');
    expect(escalateTicket(IN_PROGRESS, { ...ESCALATION, reason: 'x'.repeat(500) }, ctx).ok).toBe(true);
  });

  it('requires escalation notes (20–2,000 characters)', () => {
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, notes: '' }, ctx)).notes).toBe(
      'Summarize what has been checked, what remains unresolved and what help is needed.',
    );
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, notes: 'Checked the queue.' }, ctx)).notes).toBe(
      'Escalation notes must be at least 20 characters.',
    );
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, notes: 'x'.repeat(2001) }, ctx)).notes).toBe(
      'Escalation notes must be 2000 characters or fewer.',
    );
  });

  it('validates the reference: at most 100 characters, as issued', () => {
    expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, reference: 'A'.repeat(101) }, ctx)).reference).toBe(
      'Reference must be 100 characters or fewer.',
    );
    for (const reference of ['<script>', 'CASE 12;DROP', '-INF-1', 'SR#']) {
      expect(errors(escalateTicket(IN_PROGRESS, { ...ESCALATION, reference }, ctx)).reference, reference).toMatch(/^Enter the reference as issued/);
    }
    for (const reference of ['VND-604417', 'SR 2026/1182', 'INC#55120', 'case_88.2:a']) {
      expect(escalateTicket(IN_PROGRESS, { ...ESCALATION, reference }, ctx).ok, reference).toBe(true);
    }
  });

  it('rejects patient identifiers in the reason, notes and reference with the shared safeguard', () => {
    const result = errors(
      escalateTicket(
        IN_PROGRESS,
        { ...ESCALATION, reason: 'Result for MRN 4417702 did not cross.', notes: 'Patient DOB: 03/14/1961 affected by the failed message.', reference: 'MRN 4417702' },
        ctx,
      ),
    );
    expect(result).toEqual({
      reason: expect.stringMatching(/patient/i),
      notes: expect.stringMatching(/patient/i),
      reference: expect.stringMatching(/patient/i),
    });
  });

  it('reports every problem at once and changes nothing', () => {
    const result = errors(escalateTicket(IN_PROGRESS, {}, ctx));
    expect(Object.keys(result).sort()).toEqual(['destination', 'notes', 'reason']);
    expect(errors(escalateTicket(IN_PROGRESS, 'not an object', ctx))).toHaveProperty('destination');
  });
});

describe('resumeInvestigation', () => {
  it('returns Escalated → In Progress, keeping the escalation and the owner', () => {
    const ticket = ok(resumeInvestigation(ESCALATED, resumeInput(ESCALATED), ctx));
    expect(ticket.status).toBe('In Progress');
    expect(ticket.assignedAnalystId).toBe(ESCALATED.assignedAnalystId);
    expect(ticket.escalations).toEqual(ESCALATED.escalations);
    expect(ticket.updatedAt).toBe(NOW_ISO);
    expect(ticket.activityTimeline.at(-1)).toEqual({
      id: `INC-1011-E${String(ESCALATED.activityTimeline.length + 1).padStart(2, '0')}`,
      timestamp: NOW_ISO,
      type: 'status_changed',
      actor: 'Tadiwa Chimukoko',
      message: `Status changed from Escalated to In Progress after the Vendor Support escalation — ${RESUME_REASON}`,
      change: { from: 'Escalated', to: 'In Progress' },
    });
    expect(getActionAvailability(ticket)).toMatchObject({ resume: false, escalate: true });
  });

  it('requires a reason', () => {
    expect(errors(resumeInvestigation(ESCALATED, resumeInput(ESCALATED, ''), ctx))).toEqual({
      reason: 'Explain why investigation is resuming.',
    });
    expect(errors(resumeInvestigation(ESCALATED, resumeInput(ESCALATED, 'Done.'), ctx)).reason).toBe(
      'Reason must be at least 10 characters.',
    );
    expect(errors(resumeInvestigation(ESCALATED, resumeInput(ESCALATED, 'Vendor fixed MRN 4417702 order.'), ctx)).reason).toMatch(/patient/i);
  });

  it.each([
    ['Open', OPEN, 'This ticket is Open, not escalated, so there is no escalation to return from.'],
    ['In Progress', IN_PROGRESS, 'This ticket is In Progress, not escalated, so there is no escalation to return from.'],
    ['Pending', PENDING, 'This ticket is Pending, not escalated, so there is no escalation to return from.'],
    ['New', NEW, 'This ticket is New, not escalated, so there is no escalation to return from.'],
    ['Resolved', RESOLVED, 'Resolved — awaiting closure review. Only closure is available.'],
    ['Closed', CLOSED, 'This ticket is closed and is read-only.'],
  ])('is not available on a %s ticket', (_, ticket, message) => {
    expect(errors(resumeInvestigation(ticket, { escalationId: 'INC-1011-X01', reason: RESUME_REASON }, ctx))).toEqual({ form: message });
  });

  it('rejects a response to an escalation that is no longer current (stale form)', () => {
    for (const escalationId of ['INC-1011-X00', '', undefined]) {
      expect(errors(resumeInvestigation(ESCALATED, { escalationId, reason: RESUME_REASON }, ctx))).toEqual({
        form: "This ticket's escalation changed after this form was opened. It is now escalated to Vendor Support; review that escalation before resuming.",
      });
    }
  });

  it('only ever leaves Escalated for In Progress', () => {
    expect(STATUS_LIFECYCLE.Escalated).toEqual({ 'In Progress': 'escalation' });
    for (const status of ['Open', 'Pending', 'Resolved', 'Closed', 'New']) {
      expect(errors(changeTicketStatus(ESCALATED, { status, reason: REASON }, ctx))).toEqual({
        form: 'Status stays Escalated while the escalation is open. Resume investigation to return it to In Progress.',
      });
    }
  });
});

describe('multiple escalations', () => {
  it('escalate, resume, escalate again: both records kept, oldest first, never rewritten', () => {
    const first = ok(escalateTicket(IN_PROGRESS, { ...ESCALATION, destination: 'Infrastructure Team', reference: 'INF-1' }, ctx));
    const later = { ...ctx, now: new Date('2026-12-05T18:00:00Z') };
    const resumed = ok(resumeInvestigation(first, resumeInput(first), later));
    const noted = ok(addInvestigationNote(resumed, { title: 'Defect reproduced', details: 'Reproduced the failure on the test system with synthetic data.' }, later));
    const second = ok(escalateTicket(noted, { ...ESCALATION, destination: 'Vendor Support', reference: '' }, later));

    expect(second.escalations.map((x) => [x.id, x.destination, x.externalReference])).toEqual([
      ['INC-1013-X01', 'Infrastructure Team', 'INF-1'],
      ['INC-1013-X02', 'Vendor Support', null],
    ]);
    expect(second.escalations[0]).toEqual(first.escalations[0]);
    expect(second.status).toBe('Escalated');
    expect(second.activityTimeline.filter((e) => e.type === 'escalated')).toHaveLength(2);
    expect(second.activityTimeline.slice(0, first.activityTimeline.length)).toEqual(first.activityTimeline);

    // The resume form must name the current (second) escalation.
    expect(errors(resumeInvestigation(second, { escalationId: 'INC-1013-X01', reason: RESUME_REASON }, later))).toHaveProperty('form');
    expect(ok(resumeInvestigation(second, resumeInput(second), later)).status).toBe('In Progress');
  });

  it('continues the numbering of a seeded escalation history', () => {
    const resumed = ok(resumeInvestigation(ESCALATED, resumeInput(ESCALATED), ctx));
    const again = ok(escalateTicket(resumed, ESCALATION, ctx));
    expect(again.escalations.map((x) => x.id)).toEqual(['INC-1011-X01', 'INC-1011-X02']);
  });
});

// ---------------------------------------------------------------------------
// Resolution and closure
// ---------------------------------------------------------------------------

const RESOLUTION = {
  rootCause: '  The receiving interface listener was unavailable, causing outbound ORU result messages to remain queued.  ',
  resolutionSummary: 'The destination listener was restored and failed outbound result messages were successfully reprocessed.',
  validationPerformed: 'Three synthetic laboratory results were confirmed as delivered to the receiving EHR with the expected final status.',
};
const resolution = (ticket: Ticket, overrides: Record<string, unknown> = {}) => ({ ...RESOLUTION, basedOn: latestEventId(ticket), ...overrides });
const CLOSURE = 'Resolution and validation reviewed. No further issues reported.';
const closure = (ticket: Ticket, closureNote: unknown = CLOSURE) => ({ closureNote, basedOn: latestEventId(ticket) });
const owner = (ticket: Ticket) => analysts.find((a) => a.id === ticket.assignedAnalystId)!.name;
const resolvedTicket = () => ok(resolveTicket(IN_PROGRESS, resolution(IN_PROGRESS), ctx));

describe('resolution and closure availability', () => {
  it('offers Resolve only for an assigned In Progress ticket, and Close only for a Resolved one', () => {
    for (const ticket of seedTickets) {
      const availability = getActionAvailability(ticket);
      expect(availability.resolve, ticket.id).toBe(ticket.status === 'In Progress' && ticket.assignedAnalystId !== null);
      expect(availability.close, ticket.id).toBe(ticket.status === 'Resolved');
    }
  });

  it('keeps Resolved and Closed out of Change Status', () => {
    for (const ticket of [OPEN, IN_PROGRESS, PENDING]) {
      expect(getActionAvailability(ticket).statusOptions).not.toContain('Resolved');
      expect(getActionAvailability(ticket).statusOptions).not.toContain('Closed');
    }
    expect(transitionWorkflow('In Progress', 'Resolved')).toBe('resolution');
    expect(transitionWorkflow('Resolved', 'Closed')).toBe('closure');
  });

  it('locks a resolved ticket except for closure, and a closed ticket entirely', () => {
    const resolved = resolvedTicket();
    expect(getActionAvailability(resolved)).toMatchObject({
      readOnlyMessage: 'Resolved — awaiting closure review. Only closure is available.',
      assign: false, changePriority: false, addNote: false, escalate: false, resume: false, resolve: false, close: true,
    });
    const closed = ok(closeTicket(resolved, closure(resolved), ctx));
    expect(getActionAvailability(closed)).toMatchObject({
      readOnlyMessage: 'This ticket is closed and is read-only.',
      assign: false, changePriority: false, addNote: false, escalate: false, resume: false, resolve: false, close: false,
    });
  });
});

describe('resolveTicket', () => {
  it('resolves In Progress → Resolved with cause, corrective action and validation, keeping the owner', () => {
    const before = JSON.stringify(IN_PROGRESS);
    const ticket = resolvedTicket();
    const n = IN_PROGRESS.activityTimeline.length;
    const id = (k: number) => `INC-1013-E${String(n + k).padStart(2, '0')}`;

    expect(ticket).toMatchObject({
      status: 'Resolved',
      rootCause: RESOLUTION.rootCause.trim(),
      resolutionSummary: RESOLUTION.resolutionSummary,
      validationPerformed: RESOLUTION.validationPerformed,
      resolvedAt: NOW_ISO,
      resolvedBy: 'Tadiwa Chimukoko',
      updatedAt: NOW_ISO,
      assignedAnalystId: IN_PROGRESS.assignedAnalystId,
      closedAt: null,
      closedBy: null,
      closureNote: null,
    });
    expect(ticket.activityTimeline.slice(n)).toEqual([
      { id: id(1), timestamp: NOW_ISO, type: 'validation_completed', actor: 'Tadiwa Chimukoko', message: 'Validation completed and documented', change: null },
      { id: id(2), timestamp: NOW_ISO, type: 'resolution_added', actor: 'Tadiwa Chimukoko', message: 'Root cause and resolution summary documented', change: null },
      {
        id: id(3),
        timestamp: NOW_ISO,
        type: 'resolved',
        actor: 'Tadiwa Chimukoko',
        message: `Ticket resolved by Tadiwa Chimukoko (assigned analyst: ${owner(IN_PROGRESS)})`,
        change: { from: 'In Progress', to: 'Resolved' },
      },
    ]);
    expect(ticket.activityTimeline.slice(0, n)).toEqual(IN_PROGRESS.activityTimeline);
    expect(JSON.stringify(IN_PROGRESS)).toBe(before);
  });

  it('names only the resolver when the assigned analyst resolves', () => {
    const own = ok(assignTicket(IN_PROGRESS, { analystId: 'AN-105' }, ctx));
    expect(ok(resolveTicket(own, resolution(own), ctx)).activityTimeline.at(-1)!.message).toBe('Ticket resolved by Tadiwa Chimukoko');
  });

  it.each([
    ['New', NEW, 'Assign the ticket and move it to In Progress before resolving it.'],
    ['Open', OPEN, 'An Open ticket cannot be resolved. Move it to In Progress first.'],
    ['Pending', PENDING, 'A Pending ticket cannot be resolved. Move it to In Progress first.'],
    ['Escalated', ESCALATED, 'Resume investigation before resolving: an escalated ticket must return to In Progress first.'],
    ['Resolved', RESOLVED, 'This ticket is already resolved and is awaiting closure review.'],
    ['Closed', CLOSED, 'This ticket is closed and is read-only.'],
  ])('cannot resolve a %s ticket', (_, ticket, message) => {
    expect(errors(resolveTicket(ticket, resolution(ticket), ctx))).toEqual({ form: message });
  });

  it('requires an assigned analyst', () => {
    const unowned = { ...IN_PROGRESS, assignedAnalystId: null };
    expect(errors(resolveTicket(unowned, resolution(unowned), ctx))).toEqual({
      form: 'Assign the ticket and move it to In Progress before resolving it.',
    });
  });

  it('requires all three: root cause, resolution and validation (whitespace is not documentation)', () => {
    expect(errors(resolveTicket(IN_PROGRESS, resolution(IN_PROGRESS, { rootCause: '', resolutionSummary: '   ', validationPerformed: '\n\t ' }), ctx))).toEqual({
      rootCause: 'Describe the confirmed cause of the issue.',
      resolutionSummary: 'Describe the corrective action that was performed.',
      validationPerformed: 'Describe how correct system behavior was verified. A ticket cannot be resolved without validation.',
    });
    for (const field of ['rootCause', 'resolutionSummary', 'validationPerformed']) {
      const result = errors(resolveTicket(IN_PROGRESS, resolution(IN_PROGRESS, { [field]: undefined }), ctx));
      expect(Object.keys(result), field).toEqual([field]);
    }
  });

  it('enforces length limits after trimming', () => {
    const check = (field: string, value: string) => resolveTicket(IN_PROGRESS, resolution(IN_PROGRESS, { [field]: value }), ctx);
    expect(errors(check('rootCause', '  Too short  ')).rootCause).toBe('Root cause must be at least 10 characters.');
    expect(check('rootCause', `  ${'x'.repeat(10)}  `).ok).toBe(true);
    expect(errors(check('rootCause', 'x'.repeat(1001))).rootCause).toBe('Root cause must be 1000 characters or fewer.');
    expect(errors(check('resolutionSummary', 'Restarted it.')).resolutionSummary).toBe('Resolution summary must be at least 20 characters.');
    expect(errors(check('resolutionSummary', 'x'.repeat(2001))).resolutionSummary).toBe('Resolution summary must be 2000 characters or fewer.');
    expect(errors(check('validationPerformed', 'Looks fine now.')).validationPerformed).toBe('Validation must be at least 20 characters.');
    expect(errors(check('validationPerformed', 'x'.repeat(2001))).validationPerformed).toBe('Validation must be 2000 characters or fewer.');
    expect(check('validationPerformed', 'x'.repeat(2000)).ok).toBe(true);
  });

  it('rejects patient identifiers in every field with the shared safeguard', () => {
    const result = errors(
      resolveTicket(
        IN_PROGRESS,
        resolution(IN_PROGRESS, {
          rootCause: 'Duplicate record for MRN 4417702 caused the issue.',
          resolutionSummary: 'Merged the chart for patient name: Jane Example after review.',
          validationPerformed: 'Checked the result for DOB: 03/14/1961 in the EHR after the change.',
        }),
        ctx,
      ),
    );
    expect(Object.keys(result).sort()).toEqual(['resolutionSummary', 'rootCause', 'validationPerformed']);
    for (const message of Object.values(result)) expect(message).toMatch(/patient/i);
  });

  it('rejects a form based on an older state of the ticket (stale tab)', () => {
    const noted = ok(addInvestigationNote(IN_PROGRESS, { title: 'Late finding', details: 'A second interface shows the same failure pattern.' }, ctx));
    const stale = errors(resolveTicket(noted, resolution(IN_PROGRESS), ctx));
    expect(stale).toEqual({ form: expect.stringMatching(/^This ticket changed after this form was opened \(latest activity: Troubleshooting note added: Late finding\)/) });
    expect(errors(resolveTicket(IN_PROGRESS, { ...RESOLUTION }, ctx))).toHaveProperty('form'); // no basedOn at all
    expect(ok(resolveTicket(noted, resolution(noted), ctx)).status).toBe('Resolved');
  });

  it('cannot resolve twice', () => {
    const resolved = resolvedTicket();
    expect(errors(resolveTicket(resolved, resolution(resolved), ctx))).toEqual({
      form: 'This ticket is already resolved and is awaiting closure review.',
    });
  });

  it('requires returning from escalation first, then keeps the escalation history', () => {
    expect(errors(resolveTicket(ESCALATED, resolution(ESCALATED), ctx)).form).toMatch(/^Resume investigation/);
    const resumed = ok(resumeInvestigation(ESCALATED, { escalationId: 'INC-1011-X01', reason: 'Vendor restored the code table; resuming.' }, ctx));
    const resolved = ok(resolveTicket(resumed, resolution(resumed), ctx));
    expect(resolved.escalations).toEqual(ESCALATED.escalations);
    expect(resolved.status).toBe('Resolved');
  });
});

describe('closeTicket', () => {
  it('closes Resolved → Closed with the closure note, after the resolution', () => {
    const resolved = resolvedTicket();
    const later = { ...ctx, now: new Date('2026-12-06T15:00:00Z') };
    const closed = ok(closeTicket(resolved, closure(resolved, `  ${CLOSURE}  `), later));
    expect(closed).toMatchObject({
      status: 'Closed',
      closedAt: '2026-12-06T15:00:00.000Z',
      closedBy: 'Tadiwa Chimukoko',
      closureNote: CLOSURE,
      updatedAt: '2026-12-06T15:00:00.000Z',
      resolvedAt: NOW_ISO,
      rootCause: resolved.rootCause,
      validationPerformed: resolved.validationPerformed,
      assignedAnalystId: resolved.assignedAnalystId,
    });
    expect(closed.activityTimeline.at(-1)).toMatchObject({
      type: 'closed',
      actor: 'Tadiwa Chimukoko',
      message: `Ticket closed by Tadiwa Chimukoko — ${CLOSURE}`,
      change: { from: 'Resolved', to: 'Closed' },
    });
    expect(closed.activityTimeline.slice(0, -1)).toEqual(resolved.activityTimeline);
  });

  it.each([
    ['New', NEW], ['Open', OPEN], ['In Progress', IN_PROGRESS], ['Pending', PENDING], ['Escalated', ESCALATED],
  ])('cannot close a %s ticket', (status, ticket) => {
    expect(errors(closeTicket(ticket, closure(ticket), ctx))).toEqual({ form: `Only a resolved ticket can be closed. This ticket is ${status}.` });
  });

  it('cannot close twice', () => {
    expect(errors(closeTicket(CLOSED, closure(CLOSED), ctx))).toEqual({ form: 'This ticket is closed and is read-only.' });
  });

  it('requires a closure note of 10–500 characters without patient identifiers', () => {
    expect(errors(closeTicket(RESOLVED, closure(RESOLVED, '   '), ctx))).toEqual({ closureNote: 'Summarize the closure review.' });
    expect(errors(closeTicket(RESOLVED, closure(RESOLVED, 'Done.'), ctx)).closureNote).toBe('Closure note must be at least 10 characters.');
    expect(errors(closeTicket(RESOLVED, closure(RESOLVED, 'x'.repeat(501)), ctx)).closureNote).toBe('Closure note must be 500 characters or fewer.');
    expect(errors(closeTicket(RESOLVED, closure(RESOLVED, 'Confirmed with patient MRN 4417702.'), ctx)).closureNote).toMatch(/patient/i);
  });

  it('rejects a stale closure form', () => {
    expect(errors(closeTicket(RESOLVED, { closureNote: CLOSURE, basedOn: 'INC-1012-E01' }, ctx)).form).toMatch(/^This ticket changed after this form was opened/);
  });
});

describe('full lifecycle', () => {
  it('reads investigation → escalation → return → validation → resolution → closure, and then nothing else', () => {
    const t1 = ok(addInvestigationNote(IN_PROGRESS, { title: 'Queue reviewed', details: 'Outbound messages queued at the destination connection.' }, ctx));
    const t2 = ok(escalateTicket(t1, { destination: 'Infrastructure Team', reason: 'Listener unreachable from the interface engine.', notes: 'Application checks complete; destination port does not respond.' }, ctx));
    const t3 = ok(resumeInvestigation(t2, { escalationId: t2.escalations.at(-1)!.id, reason: 'Listener restored by infrastructure; resuming.' }, ctx));
    const t4 = ok(resolveTicket(t3, resolution(t3), ctx));
    const t5 = ok(closeTicket(t4, closure(t4), ctx));

    expect(t5.activityTimeline.slice(IN_PROGRESS.activityTimeline.length).map((e) => e.type)).toEqual([
      'note_added', 'escalated', 'status_changed', 'status_changed', 'validation_completed', 'resolution_added', 'resolved', 'closed',
    ]);
    const after = [
      assignTicket(t5, { analystId: 'AN-101' }, ctx),
      changeTicketStatus(t5, { status: 'Open', reason: REASON }, ctx),
      changeTicketPriority(t5, { priority: 'Low', reason: REASON }, ctx),
      addInvestigationNote(t5, { title: 'After closure', details: 'Should never be recorded on a closed ticket.' }, ctx),
      escalateTicket(t5, { destination: 'Vendor Support', reason: REASON, notes: REASON }, ctx),
      resolveTicket(t5, resolution(t5), ctx),
      closeTicket(t5, closure(t5), ctx),
    ];
    for (const result of after) expect(errors(result).form).toBe('This ticket is closed and is read-only.');
  });
});

describe('seeded outcomes meet the live rules', () => {
  const resolvedSeeds = seedTickets.filter((t) => t.resolvedAt !== null);
  it.each(resolvedSeeds.map((t) => [t.id, t] as const))('%s documents cause, corrective action and validation', (_, t) => {
    const fits = (value: string | null, limits: { min: number; max: number }) =>
      value !== null && value.trim() === value && value.length >= limits.min && value.length <= limits.max && !containsPatientIdentifier(value);
    expect(fits(t.rootCause, ACTION_LIMITS.rootCause)).toBe(true);
    expect(fits(t.resolutionSummary, ACTION_LIMITS.resolutionSummary)).toBe(true);
    expect(fits(t.validationPerformed, ACTION_LIMITS.validationPerformed)).toBe(true);
    expect(t.assignedAnalystId).not.toBeNull();
    if (t.status === 'Closed') expect(fits(t.closureNote, ACTION_LIMITS.closureNote)).toBe(true);
  });
});

describe('validation guidance', () => {
  it('suggests checks that fit the issue type, without filling anything in', () => {
    expect(validationGuidanceFor(byId('INC-1021')).label).toBe('an interface issue');
    expect(validationGuidanceFor(byId('INC-1009')).label).toBe('an access issue');
    expect(validationGuidanceFor(byId('INC-1003')).label).toBe('a configuration issue');
    expect(validationGuidanceFor(byId('INC-1006')).label).toBe('an order-entry issue');
    expect(validationGuidanceFor(byId('INC-1008')).label).toBe('a laboratory result issue');
  });
});
