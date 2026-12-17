import { beforeEach, describe, expect, it } from 'vitest';
import { analysts } from '../../src/data/analysts';
import { seedTickets } from '../../src/data/tickets';
import { TicketActionError, TicketServiceUnavailableError, TicketValidationError } from '../../src/services/ticketService';
import { VALID_DRAFT } from '../../src/test/fixtures';
import { calculateDashboardMetrics, getRecentTickets } from '../../src/utils/ticketMetrics';
import { applyTicketQuery, parseTicketQuery } from '../../src/utils/ticketQuery';
import { createPool } from '../db/pool';
import { NOW, asAnalyst, createStack, databaseFingerprint, db, resetTestDatabase } from './harness';

/**
 * The browser ticket service end to end: service → HTTP API → workflow
 * rules → PostgreSQL. A new session (`session()`) stands in for a page
 * reload or a second analyst: it shares nothing with the first except the
 * database.
 */

const byId = new Map(analysts.map((a) => [a.id, a]));

const session = () => asAnalyst(createStack().service);
type Session = ReturnType<typeof session>;

const queue = async (service: Session, qs: string) =>
  applyTicketQuery(await service.listTickets(), parseTicketQuery(new URLSearchParams(qs), analysts), byId);

beforeEach(resetTestDatabase);

describe('ticketService.createTicket', () => {
  it('creates the next ticket as New and unassigned, with no outcome recorded', async () => {
    const service = session();
    const ticket = await service.createTicket(VALID_DRAFT);

    expect(ticket).toMatchObject({
      id: 'INC-1025',
      title: VALID_DRAFT.title,
      status: 'New',
      assignedAnalystId: null,
      createdAt: NOW.toISOString(),
      updatedAt: NOW.toISOString(),
      rootCause: null,
      resolutionSummary: null,
      validationPerformed: null,
      resolvedAt: null,
      closedAt: null,
      closureNote: null,
      troubleshootingNotes: [],
      escalations: [],
    });
    expect(ticket.activityTimeline).toHaveLength(1);
    expect(ticket.activityTimeline[0]).toMatchObject({ type: 'created', actor: 'Tafara Madziva' });
    expect(await service.getTicketById('inc-1025')).toEqual(ticket);
  });

  it('numbers consecutive tickets without collisions', async () => {
    const service = session();
    const ids = [];
    for (let i = 0; i < 3; i++) ids.push((await service.createTicket(VALID_DRAFT)).id);
    expect(ids).toEqual(['INC-1025', 'INC-1026', 'INC-1027']);
  });

  it('continues after tickets created in another session', async () => {
    const a = session();
    const b = session();
    await a.createTicket(VALID_DRAFT);
    expect((await b.createTicket(VALID_DRAFT)).id).toBe('INC-1026');
    expect((await a.listTickets()).map((t) => t.id).slice(-2)).toEqual(['INC-1025', 'INC-1026']);
  });

  it('gives concurrent submissions distinct, sequential ids', async () => {
    const created = await Promise.all(Array.from({ length: 8 }, () => session().createTicket(VALID_DRAFT)));
    expect(created.map((t) => t.id).sort()).toEqual(Array.from({ length: 8 }, (_, i) => `INC-${1025 + i}`));
    expect(await session().listTickets()).toHaveLength(32);
  });

  it('rejects an invalid submission with field errors and stores nothing', async () => {
    const service = session();
    const before = await databaseFingerprint();
    const attempt = service.createTicket({ ...VALID_DRAFT, title: '', priority: 'Urgent' });
    await expect(attempt).rejects.toBeInstanceOf(TicketValidationError);
    await attempt.catch((error: TicketValidationError) => {
      expect(Object.keys(error.errors).sort()).toEqual(['priority', 'title']);
    });
    expect(await databaseFingerprint()).toEqual(before);
    expect(await service.listTickets()).toHaveLength(seedTickets.length);
  });

  it('persists created tickets for later sessions and never alters the seed files', async () => {
    const before = JSON.stringify(seedTickets);
    await session().createTicket(VALID_DRAFT);

    expect(await session().getTicketById('INC-1025')).not.toBeNull();
    expect(JSON.stringify(seedTickets)).toBe(before);
    expect(seedTickets).toHaveLength(24);
  });

  it('never shows a stored ticket that fails validation, and keeps working', async () => {
    // Corrupt one stored ticket behind the application's back: a note with no matching history event.
    await db.query(
      `INSERT INTO investigation_notes (id, ticket_id, position, created_at, author, title, detail)
       VALUES ('INC-1001-N99', 'INC-1001', 99, '2026-11-18T15:00:00Z', 'Unknown', 'Injected', 'Not recorded in the history.')`,
    );
    const service = session();
    const tickets = await service.listTickets();
    expect(tickets).toHaveLength(23);
    expect(tickets.map((t) => t.id)).not.toContain('INC-1001');
    await expect(service.getTicketById('INC-1001')).rejects.toBeInstanceOf(TicketServiceUnavailableError);
    expect((await service.createTicket(VALID_DRAFT)).id).toBe('INC-1025');
  });
});

describe('created tickets in the rest of the application', () => {
  it('appear in the queue, search, filters and sorting like seeded tickets', async () => {
    const service = session();
    await service.createTicket(VALID_DRAFT);

    expect(await queue(service, '')).toHaveLength(25);
    expect((await queue(service, ''))[0].id).toBe('INC-1025'); // newest first by default
    expect((await queue(service, 'search=inc-1025')).map((t) => t.id)).toEqual(['INC-1025']);
    expect((await queue(service, 'search=flowsheet saving')).map((t) => t.id)).toEqual(['INC-1025']);
    expect((await queue(service, 'search=tafara')).map((t) => t.id)).toEqual(['INC-1025']);
    expect((await queue(service, 'status=new')).map((t) => t.id)).toContain('INC-1025');
    expect((await queue(service, 'analyst=unassigned')).map((t) => t.id)).toContain('INC-1025');
    expect(
      (await queue(service, 'status=new&priority=high&application=clinical-documentation&department=nursing')).map((t) => t.id),
    ).toEqual(['INC-1025']);
    expect((await queue(service, 'sort=id&dir=desc'))[0].id).toBe('INC-1025');
    expect(await queue(service, 'status=closed')).not.toContainEqual(expect.objectContaining({ id: 'INC-1025' }));
  });

  it('update dashboard metrics and Recent Tickets', async () => {
    const service = session();
    const before = calculateDashboardMetrics(seedTickets);
    await service.createTicket({ ...VALID_DRAFT, priority: 'Critical' });
    const tickets = await service.listTickets();
    const after = calculateDashboardMetrics(tickets);

    expect(after).toMatchObject({
      active: before.active + 1,
      new: before.new + 1,
      unassigned: before.unassigned + 1,
      urgent: before.urgent + 1,
      critical: before.critical + 1,
      resolved: before.resolved,
      averageResolutionMs: before.averageResolutionMs,
    });
    expect(getRecentTickets(tickets, 7)[0].id).toBe('INC-1025');
  });

  it('dashboard metrics from the database match the seed data exactly', async () => {
    expect(calculateDashboardMetrics(await session().listTickets())).toEqual(calculateDashboardMetrics(seedTickets));
  });
});

// ---------------------------------------------------------------------------
// Analyst actions
// ---------------------------------------------------------------------------

const REASON = 'Beginning investigation of the reported issue.';
const ids = (tickets: { id: string }[]) => tickets.map((t) => t.id);

describe('analyst actions through the service', () => {
  it('works a New ticket: assign, open, start, document — and keeps it for the next session', async () => {
    const service = session();
    await service.assignTicket('INC-1023', { analystId: 'AN-101' });
    await service.updateTicketStatus('INC-1023', { status: 'Open', reason: 'Ticket reviewed and accepted by LIS support.' });
    await service.updateTicketStatus('inc-1023', { status: 'In Progress', reason: REASON });
    const ticket = await service.addInvestigationNote('INC-1023', {
      title: 'LIS result verified',
      details: 'Result confirmed as Final in the LIS; not yet visible in the receiving EHR.',
    });
    expect(ticket).toMatchObject({ status: 'In Progress', assignedAnalystId: 'AN-101', updatedAt: NOW.toISOString() });
    expect(ticket.activityTimeline.slice(-4).map((e) => e.type)).toEqual(['assigned', 'status_changed', 'status_changed', 'note_added']);

    expect(await session().getTicketById('INC-1023')).toEqual(ticket);
    const { rows } = await db.query(`SELECT version FROM tickets WHERE id = 'INC-1023'`);
    expect(rows[0].version).toBe(5); // seeded at 1, four saved changes
  });

  it('works created tickets as well as seeded ones', async () => {
    const service = session();
    await service.createTicket(VALID_DRAFT);
    const ticket = await service.assignTicket('INC-1025', { analystId: 'AN-104' });
    expect(ticket.assignedAnalystId).toBe('AN-104');
  });

  it('rejects invalid actions with field errors and changes nothing', async () => {
    const service = session();
    const before = await service.getTicketById('INC-1013');
    const fingerprint = await databaseFingerprint();
    const attempts = [
      () => service.assignTicket('INC-1013', { analystId: 'AN-999' }),
      () => service.updateTicketStatus('INC-1013', { status: 'Resolved', reason: REASON }),
      () => service.updateTicketStatus('INC-1013', { status: 'Pending', reason: '' }),
      () => service.updateTicketPriority('INC-1013', { priority: 'Urgent', reason: REASON }),
      () => service.addInvestigationNote('INC-1013', { title: '', details: '' }),
      () => service.assignTicket('INC-1001', { analystId: 'AN-101' }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toMatchObject({ reason: 'rejected' });
    expect(await service.getTicketById('INC-1013')).toEqual(before);
    expect(await databaseFingerprint()).toEqual(fingerprint);
  });

  it('reports an unknown ticket', async () => {
    await expect(session().assignTicket('INC-9999', { analystId: 'AN-101' })).rejects.toMatchObject({
      reason: 'not_found',
      errors: { form: 'Ticket INC-9999 was not found.' },
    });
  });

  it('records actions against the signed-in analyst', async () => {
    const service = session();
    expect(await service.getSession()).toMatchObject({ id: 'USR-105', analystId: 'AN-105' });
    const ticket = await service.addInvestigationNote('INC-1013', {
      title: 'Workflow reproduced',
      details: 'Reproduced with a test patient in the training environment.',
    });
    expect(ticket.troubleshootingNotes.at(-1)!.author).toBe('Tadiwa Chimukoko');
    const { rows } = await db.query(`SELECT author_analyst_id FROM investigation_notes WHERE id = $1`, [ticket.troubleshootingNotes.at(-1)!.id]);
    expect(rows[0].author_analyst_id).toBe('AN-105');
    const events = await db.query(`SELECT actor, recorded_by_user_id, recorded_by_role FROM activity_events WHERE ticket_id = 'INC-1013' ORDER BY position DESC LIMIT 1`);
    expect(events.rows[0]).toEqual({ actor: 'Tadiwa Chimukoko', recorded_by_user_id: 'USR-105', recorded_by_role: 'analyst' });
  });

  it('reports the database being unavailable, and saves nothing', async () => {
    const unreachable = createPool('postgres://resolvedesk:unused@127.0.0.1:1/resolvedesk_test', { max: 1 });
    const stack = createStack({ database: unreachable });
    // Signed in before the outage: the browser still holds its session cookie.
    stack.jar.set('resolvedesk_session', 's'.repeat(43));
    const offline = asAnalyst(stack.service);
    await expect(offline.listTickets()).rejects.toBeInstanceOf(TicketServiceUnavailableError);
    await expect(offline.updateTicketPriority('INC-1023', { priority: 'Low', reason: REASON, basedOn: 'INC-1023-E01' })).rejects.toBeInstanceOf(
      TicketServiceUnavailableError,
    );
    await expect(offline.createTicket(VALID_DRAFT)).rejects.toBeInstanceOf(TicketServiceUnavailableError);
    await unreachable.end();
    expect((await session().getTicketById('INC-1023'))!.priority).toBe(seedTickets.find((t) => t.id === 'INC-1023')!.priority);
  });
});

describe('analyst actions in the queue and dashboard', () => {
  it('move a ticket between filters (status, analyst, unassigned, priority)', async () => {
    const service = session();
    expect(ids(await queue(service, 'analyst=unassigned'))).toContain('INC-1023');

    await service.assignTicket('INC-1023', { analystId: 'AN-101' });
    await service.updateTicketStatus('INC-1023', { status: 'Open', reason: REASON });
    await service.updateTicketStatus('INC-1023', { status: 'In Progress', reason: REASON });
    await service.updateTicketPriority('INC-1023', { priority: 'Critical', reason: 'Impact confirmed across the laboratory.' });

    expect(ids(await queue(service, 'analyst=unassigned'))).not.toContain('INC-1023');
    expect(ids(await queue(service, 'status=in-progress'))).toContain('INC-1023');
    expect(ids(await queue(service, 'status=new'))).not.toContain('INC-1023');
    expect(ids(await queue(service, 'analyst=an-101'))).toContain('INC-1023');
    expect(ids(await queue(service, 'priority=critical'))).toContain('INC-1023');
    expect(ids(await queue(service, 'search=rutendo moyo'))).toContain('INC-1023');
    expect((await queue(service, 'sort=priority'))[0].priority).toBe('Critical');
    const byAnalyst = await queue(service, 'sort=analyst');
    expect(byAnalyst.findIndex((t) => t.id === 'INC-1023')).toBeLessThan(byAnalyst.findIndex((t) => t.assignedAnalystId === null));
  });

  it('update dashboard metrics', async () => {
    const service = session();
    const before = calculateDashboardMetrics(await service.listTickets());
    await service.assignTicket('INC-1023', { analystId: 'AN-101' });
    await service.updateTicketStatus('INC-1023', { status: 'Open', reason: REASON });
    await service.updateTicketStatus('INC-1023', { status: 'In Progress', reason: REASON });
    await service.updateTicketPriority('INC-1013', { priority: 'Critical', reason: 'Department-wide impact confirmed.' });
    const after = calculateDashboardMetrics(await session().listTickets());

    expect(after).toMatchObject({
      active: before.active,
      new: before.new - 1,
      unassigned: before.unassigned - 1,
      inProgress: before.inProgress + 1,
      critical: before.critical + 1,
    });
  });
});

// ---------------------------------------------------------------------------
// Escalation
// ---------------------------------------------------------------------------

const ESCALATION = {
  destination: 'Interface Team',
  reason: 'Outbound ORU messages fail after application-level troubleshooting.',
  notes: 'Confirmed the result is final in the LIS and the outbound message was generated. Interface engine review requested.',
  reference: 'CHG-40021',
};
const RESUME = 'Interface Team corrected the outbound route. Resuming queue recovery and validation.';

describe('escalation through the service', () => {
  it('escalates, resumes and escalates again, keeping the owner and every record for the next session', async () => {
    const service = session();
    const owner = (await service.getTicketById('INC-1013'))!.assignedAnalystId;

    const escalated = await service.escalateTicket('INC-1013', ESCALATION);
    expect(escalated).toMatchObject({ status: 'Escalated', assignedAnalystId: owner });

    await service.addInvestigationNote('INC-1013', { title: 'Vendor case opened', details: 'Interface Team confirmed the route; awaiting their fix.' });
    await service.updateTicketPriority('INC-1013', { priority: 'Critical', reason: 'Results delayed for every ED location.' });
    await service.assignTicket('INC-1013', { analystId: 'AN-103', reason: 'Interface analyst to coordinate' });
    await expect(service.updateTicketStatus('INC-1013', { status: 'Open', reason: REASON })).rejects.toBeInstanceOf(TicketActionError);
    await expect(service.escalateTicket('INC-1013', ESCALATION)).rejects.toMatchObject({
      errors: { form: 'This ticket is already escalated to Interface Team. Resume investigation before escalating it again.' },
    });

    await service.resumeInvestigation('INC-1013', { escalationId: 'INC-1013-X01', reason: RESUME });
    const ticket = await service.escalateTicket('INC-1013', { ...ESCALATION, destination: 'Vendor Support', reference: 'VND-77120' });

    expect(ticket.escalations.map((x) => x.destination)).toEqual(['Interface Team', 'Vendor Support']);
    expect(ticket.assignedAnalystId).toBe('AN-103');
    expect(await session().getTicketById('INC-1013')).toEqual(ticket);
  });

  it('rejects invalid escalations atomically: no status change, record or event', async () => {
    const service = session();
    const before = await service.getTicketById('INC-1013');
    const fingerprint = await databaseFingerprint();
    const attempts = [
      () => service.escalateTicket('INC-1013', { ...ESCALATION, destination: 'Help Desk' }),
      () => service.escalateTicket('INC-1013', { ...ESCALATION, reason: '' }),
      () => service.escalateTicket('INC-1013', { ...ESCALATION, notes: 'Too short.' }),
      () => service.escalateTicket('INC-1013', { ...ESCALATION, reference: '<b>' }),
      () => service.escalateTicket('INC-1013', { ...ESCALATION, notes: 'Message for MRN 4417702 failed to cross the interface.' }),
      () => service.escalateTicket('INC-1023', ESCALATION), // New
      () => service.escalateTicket('INC-1012', ESCALATION), // Resolved
      () => service.escalateTicket('INC-1001', ESCALATION), // Closed
      () => service.resumeInvestigation('INC-1013', { escalationId: 'INC-1013-X01', reason: RESUME }), // not escalated
      () => service.resumeInvestigation('INC-1011', { escalationId: 'INC-1011-X01', reason: '' }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toBeInstanceOf(TicketActionError);
    expect(await service.getTicketById('INC-1013')).toEqual(before);
    expect(await databaseFingerprint()).toEqual(fingerprint);
  });

  it('rejects stale changes from a second analyst without duplicate or contradictory events', async () => {
    const a = session();
    const b = session();

    // Both see INC-1013 In Progress; B escalates first.
    const seenByA = await a.basis('INC-1013');
    await b.escalateTicket('INC-1013', ESCALATION);
    await expect(a.escalateTicket('INC-1013', { ...ESCALATION, destination: 'Database Team', basedOn: seenByA })).rejects.toMatchObject({
      reason: 'stale',
      errors: { form: expect.stringContaining('already escalated to Interface Team') },
    });

    // A opened Resume for the first escalation; meanwhile B resumed and escalated elsewhere.
    const resumeBasis = await a.basis('INC-1013');
    await b.resumeInvestigation('INC-1013', { escalationId: 'INC-1013-X01', reason: RESUME });
    await b.escalateTicket('INC-1013', { ...ESCALATION, destination: 'Vendor Support' });
    await expect(
      a.resumeInvestigation('INC-1013', { escalationId: 'INC-1013-X01', reason: RESUME, basedOn: resumeBasis }),
    ).rejects.toMatchObject({ reason: 'stale', errors: { form: expect.stringContaining('now escalated to Vendor Support') } });

    const ticket = (await a.getTicketById('INC-1013'))!;
    expect(ticket.status).toBe('Escalated');
    expect(ticket.escalations.map((x) => x.destination)).toEqual(['Interface Team', 'Vendor Support']);
    expect(ticket.activityTimeline.filter((e) => e.type === 'escalated')).toHaveLength(2);
    expect(ticket.activityTimeline.filter((e) => e.change?.from === 'Escalated')).toHaveLength(1);
  });

  it('rejects a change that is still allowed but was made against an older state', async () => {
    const a = session();
    const b = session();
    const seenByA = await a.basis('INC-1013');
    await b.updateTicketPriority('INC-1013', { priority: 'Critical', reason: 'Department-wide impact confirmed.' });
    const fingerprint = await databaseFingerprint();

    await expect(
      a.addInvestigationNote('INC-1013', { title: 'Queue reviewed', details: 'Outbound queue reviewed; 14 messages held.', basedOn: seenByA }),
    ).rejects.toMatchObject({
      reason: 'stale',
      errors: { form: expect.stringMatching(/^This ticket changed after this form was opened \(latest activity: Priority changed/) },
    });
    expect(await databaseFingerprint()).toEqual(fingerprint);

    // Based on the latest state, the same note is accepted.
    await expect(a.addInvestigationNote('INC-1013', { title: 'Queue reviewed', details: 'Outbound queue reviewed; 14 messages held.' })).resolves.toMatchObject({
      status: 'In Progress',
    });
  });
});

describe('escalation in the queue and dashboard', () => {
  it('moves the ticket between Escalated and In Progress in filters and counts', async () => {
    const service = session();
    const before = calculateDashboardMetrics(await service.listTickets());

    await service.escalateTicket('INC-1013', ESCALATION);
    const escalated = calculateDashboardMetrics(await service.listTickets());
    expect(escalated).toMatchObject({ active: before.active, escalated: before.escalated + 1, inProgress: before.inProgress - 1 });
    expect(ids(await queue(service, 'status=escalated'))).toContain('INC-1013');
    expect(ids(await queue(service, 'status=in-progress'))).not.toContain('INC-1013');

    await service.resumeInvestigation('INC-1013', { escalationId: 'INC-1013-X01', reason: RESUME });
    const resumed = calculateDashboardMetrics(await service.listTickets());
    expect(resumed).toMatchObject({ escalated: before.escalated, inProgress: before.inProgress, active: before.active });
    expect(ids(await queue(service, 'status=escalated'))).not.toContain('INC-1013');
    expect(ids(await queue(service, 'status=in-progress'))).toContain('INC-1013');
  });
});

// ---------------------------------------------------------------------------
// Resolution and closure
// ---------------------------------------------------------------------------

const RESOLUTION = {
  rootCause: 'The receiving interface listener was unavailable, causing outbound ORU result messages to remain queued.',
  resolutionSummary: 'The destination listener was restored and failed outbound result messages were reprocessed.',
  validationPerformed: 'Three synthetic laboratory results were confirmed in the receiving EHR with the expected final status.',
};
const CLOSURE = 'Resolution and validation reviewed. No further issues reported.';

describe('resolution and closure through the service', () => {
  it('resolves and closes, keeping ownership, and both persist for the next session', async () => {
    const service = session();
    const ownerId = (await service.getTicketById('INC-1013'))!.assignedAnalystId;

    const resolved = await service.resolveTicket('INC-1013', RESOLUTION);
    expect(resolved).toMatchObject({ status: 'Resolved', resolvedBy: 'Tadiwa Chimukoko', assignedAnalystId: ownerId });
    expect(await session().getTicketById('INC-1013')).toEqual(resolved);

    const closed = await service.closeTicket('INC-1013', { closureNote: CLOSURE });
    expect(closed).toMatchObject({ status: 'Closed', closedBy: 'Tadiwa Chimukoko', closureNote: CLOSURE, rootCause: RESOLUTION.rootCause });
    expect(await session().getTicketById('INC-1013')).toEqual(closed);
  });

  it('rejects incomplete documentation atomically: nothing stored, nothing recorded', async () => {
    const service = session();
    const before = await service.getTicketById('INC-1013');
    const fingerprint = await databaseFingerprint();
    for (const missing of ['rootCause', 'resolutionSummary', 'validationPerformed']) {
      await expect(service.resolveTicket('INC-1013', { ...RESOLUTION, [missing]: '  ' })).rejects.toMatchObject({
        errors: { [missing]: expect.any(String) },
      });
    }
    await expect(service.resolveTicket('INC-1004', RESOLUTION)).rejects.toBeInstanceOf(TicketActionError); // Pending
    await expect(service.closeTicket('INC-1013', { closureNote: CLOSURE })).rejects.toBeInstanceOf(TicketActionError); // not resolved
    await expect(service.closeTicket('INC-1012', { closureNote: '' })).rejects.toBeInstanceOf(TicketActionError);
    expect(await service.getTicketById('INC-1013')).toEqual(before);
    expect(await databaseFingerprint()).toEqual(fingerprint);
  });

  it('rejects stale and duplicate resolution and closure from a second analyst', async () => {
    const a = session();
    const b = session();
    const seenByA = await a.basis('INC-1013');

    // B documents a new finding while A is filling in the resolution.
    await b.addInvestigationNote('INC-1013', { title: 'Second feed affected', details: 'The urgent care board shows the same gap.' });
    await expect(a.resolveTicket('INC-1013', { ...RESOLUTION, basedOn: seenByA })).rejects.toMatchObject({
      reason: 'stale',
      errors: { form: expect.stringContaining('This ticket changed after this form was opened') },
    });

    // B resolves; A's resolution (even if re-based) is a duplicate.
    await b.resolveTicket('INC-1013', RESOLUTION);
    await expect(a.resolveTicket('INC-1013', RESOLUTION)).rejects.toMatchObject({
      errors: { form: 'This ticket is already resolved and is awaiting closure review.' },
    });

    // Both open Close; B closes first.
    const closeBasis = await a.basis('INC-1013');
    await b.closeTicket('INC-1013', { closureNote: CLOSURE, basedOn: closeBasis });
    await expect(a.closeTicket('INC-1013', { closureNote: CLOSURE, basedOn: closeBasis })).rejects.toMatchObject({
      errors: { form: 'This ticket is closed and is read-only.' },
    });

    const ticket = (await a.getTicketById('INC-1013'))!;
    expect(ticket.activityTimeline.filter((e) => e.type === 'resolved')).toHaveLength(1);
    expect(ticket.activityTimeline.filter((e) => e.type === 'closed')).toHaveLength(1);
  });
});

describe('resolution and closure in the queue and dashboard', () => {
  it('moves the ticket from active to resolved to closed in counts, filters, sorting and time to resolution', async () => {
    const service = session();
    const before = calculateDashboardMetrics(await service.listTickets());

    await service.resolveTicket('INC-1013', RESOLUTION);
    const resolved = calculateDashboardMetrics(await service.listTickets());
    expect(resolved).toMatchObject({
      active: before.active - 1,
      inProgress: before.inProgress - 1,
      resolved: before.resolved + 1,
      awaitingClosure: before.awaitingClosure + 1,
      resolutionSampleSize: before.resolutionSampleSize + 1,
    });
    const ticket = (await service.getTicketById('INC-1013'))!;
    const ms = Date.parse(ticket.resolvedAt!) - Date.parse(ticket.createdAt);
    expect(resolved.averageResolutionMs).toBeCloseTo((before.averageResolutionMs! * before.resolutionSampleSize + ms) / resolved.resolutionSampleSize);
    expect(ids(await queue(service, 'status=resolved'))).toContain('INC-1013');
    expect(ids(await queue(service, 'status=in-progress'))).not.toContain('INC-1013');
    const byStatus = ids(await queue(service, 'sort=status'));
    expect(byStatus.indexOf('INC-1013')).toBeGreaterThan(byStatus.indexOf('INC-1022')); // after In Progress tickets
    expect(ids(await queue(service, 'search=listener was unavailable'))).toEqual([]); // search covers intake fields, not outcomes

    await service.closeTicket('INC-1013', { closureNote: CLOSURE });
    const closed = calculateDashboardMetrics(await service.listTickets());
    expect(closed).toMatchObject({
      active: resolved.active,
      resolved: resolved.resolved,
      awaitingClosure: resolved.awaitingClosure - 1,
      averageResolutionMs: resolved.averageResolutionMs, // closure does not change time to resolution
    });
    expect(ids(await queue(service, 'status=closed'))).toContain('INC-1013');
    expect(ids(await queue(service, 'status=resolved'))).not.toContain('INC-1013');
  });
});
