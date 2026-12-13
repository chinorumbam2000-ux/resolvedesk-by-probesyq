import { beforeEach, describe, expect, it } from 'vitest';
import { AUTH_MESSAGES, PERMISSIONS, ROLE_PERMISSIONS } from '../../src/auth/permissions';
import { PermissionDeniedError, TicketActionError } from '../../src/services/ticketErrors';
import { VALID_DRAFT } from '../../src/test/fixtures';
import { createTicketCommands } from '../ticketCommands';
import { asAnalyst, createStack, databaseFingerprint, db, resetTestDatabase, USERS, type AccountName } from './harness';

/**
 * Role-based access control, enforced by the API (never only by hiding
 * buttons): what requesters, analysts and administrators can and cannot do.
 */

beforeEach(resetTestDatabase);

const browser = (as: AccountName) => createStack({ as });
const latest = async (id: string) => (await asAnalyst(browser('tadiwa').service).basis(id));
const json = { 'content-type': 'application/json' };

const REASON = 'Beginning investigation of the reported issue.';
const ESCALATION = {
  destination: 'Interface Team',
  reason: 'Outbound ORU messages fail after application-level troubleshooting.',
  notes: 'Confirmed the result is final in the LIS and the outbound message was generated. Interface engine review requested.',
  reference: 'CHG-40021',
};
const RESOLUTION = {
  rootCause: 'The receiving interface listener was unavailable, causing outbound ORU result messages to remain queued.',
  resolutionSummary: 'The destination listener was restored and failed outbound result messages were reprocessed.',
  validationPerformed: 'Three synthetic laboratory results were confirmed in the receiving EHR with the expected final status.',
};

/** Valid input for each analyst endpoint on INC-1021 (Open, assigned to Farai Chikowore). */
const ANALYST_ACTIONS = {
  assignment: { analystId: 'AN-101' },
  status: { status: 'In Progress', reason: REASON },
  priority: { priority: 'High', reason: 'Impact confirmed across departments.' },
  notes: { title: 'Interface reviewed', details: 'Outbound ORU messages reviewed in the engine.' },
  escalations: ESCALATION,
  resume: { escalationId: 'INC-1021-X01', reason: 'Resuming after the interface review.' },
  resolution: RESOLUTION,
  closure: { closureNote: 'Reviewed and closed.' },
} as const;

describe('the permission model', () => {
  it('grants requesters only creating and viewing their own tickets', () => {
    expect([...ROLE_PERMISSIONS.requester].sort()).toEqual(['ticket:create', 'ticket:view_own']);
  });

  it('gives administrators every analyst permission plus read-only user visibility', () => {
    expect(ROLE_PERMISSIONS.admin).toEqual(expect.arrayContaining([...ROLE_PERMISSIONS.analyst, 'user:view']));
    expect(ROLE_PERMISSIONS.analyst).not.toContain('user:view');
    expect(ROLE_PERMISSIONS.analyst).not.toContain('ticket:view_own');
    for (const role of Object.values(ROLE_PERMISSIONS)) for (const p of role) expect(PERMISSIONS).toContain(p);
  });
});

describe('requesters', () => {
  it('create tickets as themselves: name and role come from the account, never the form', async () => {
    const tatenda = browser('tatenda');
    const ticket = await tatenda.service.createTicket({ ...VALID_DRAFT, requesterName: 'Dr. Someone Else', requesterRole: 'Physician' });
    expect(ticket).toMatchObject({ requester: 'Tatenda Mhlanga', requesterRole: 'Laboratory Technologist', status: 'New' });
    // Department, application, module, category, impact, patient-care impact, workaround and suggested priority are kept.
    expect(ticket).toMatchObject({
      department: VALID_DRAFT.department,
      application: VALID_DRAFT.application,
      module: VALID_DRAFT.module,
      category: VALID_DRAFT.category,
      priority: VALID_DRAFT.priority,
      impact: { scope: VALID_DRAFT.impactScope, patientCareImpact: true, description: VALID_DRAFT.impactDescription, workaround: null },
    });
    expect(ticket.activityTimeline[0]).toMatchObject({ type: 'created', actor: 'Tatenda Mhlanga' });

    const { rows } = await db.query(
      `SELECT t.requester_user_id, e.recorded_by_user_id, e.recorded_by_role
         FROM tickets t JOIN activity_events e ON e.ticket_id = t.id WHERE t.id = $1`,
      [ticket.id],
    );
    expect(rows).toEqual([{ requester_user_id: 'USR-301', recorded_by_user_id: 'USR-301', recorded_by_role: 'requester' }]);
  });

  it('keep a role title that is not in the list as "Other"', async () => {
    const ticket = await browser('susan').service.createTicket(VALID_DRAFT);
    expect(ticket).toMatchObject({ requester: 'Susan Garande', requesterRole: 'Laboratory Client Services Representative' });
  });

  it('see only their own tickets, in the requester view', async () => {
    const tatenda = browser('tatenda');
    expect(await tatenda.service.listMyTickets()).toEqual([]);
    const created = await tatenda.service.createTicket(VALID_DRAFT);
    const mine = await tatenda.service.listMyTickets();
    expect(mine.map((t) => t.id)).toEqual([created.id]);

    const susan = await browser('susan').service.listMyTickets();
    expect(susan.map((t) => t.id)).toEqual(['INC-1021']);
  });

  it('see progress but not internal support documentation', async () => {
    const tadiwa = asAnalyst(browser('tadiwa').service);
    await tadiwa.addInvestigationNote('INC-1021', { title: 'Internal finding', details: 'Comment segment truncated by the engine map.' });
    await tadiwa.updateTicketStatus('INC-1021', { status: 'In Progress', reason: 'Working with the interface team today.' });

    const view = (await browser('susan').service.getMyTicket('INC-1021'))!;
    expect(view).toMatchObject({ id: 'INC-1021', status: 'In Progress', assignedAnalyst: { name: 'Farai Chikowore', role: 'Interface Analyst' } });
    expect(view.updates.map((u) => u.message)).toEqual([
      'Ticket submitted',
      'Assigned to Farai Chikowore',
      'Status changed from New to Open',
      'Status changed from Open to In Progress',
    ]);
    const body = JSON.stringify(view);
    for (const hidden of ['troubleshootingNotes', 'Internal finding', 'Working with the interface team', 'activityTimeline', 'escalations', 'rootCause']) {
      expect(body).not.toContain(hidden);
    }
  });

  it("cannot view another requester's ticket (403), and unknown tickets are 404", async () => {
    const tatenda = browser('tatenda');
    await expect(tatenda.service.getMyTicket('INC-1021')).rejects.toBeInstanceOf(PermissionDeniedError);
    const response = await tatenda.inject('/api/my/tickets/INC-1021');
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual({ error: { code: 'forbidden', message: AUTH_MESSAGES.forbidden } });
    expect((await tatenda.inject('/api/my/tickets/INC-4040')).statusCode).toBe(404);
    // Seeded tickets with no requester account belong to nobody who can sign in.
    expect((await tatenda.inject('/api/my/tickets/INC-1001')).statusCode).toBe(403);
  });

  it.each([
    ['GET', '/api/tickets'],
    ['GET', '/api/tickets/INC-1021'],
    ['GET', '/api/analysts'],
    ['GET', '/api/users'],
  ] as const)('cannot browse the support queue or directories: %s %s is 403', async (method, url) => {
    for (const who of ['tatenda', 'susan'] as const) {
      const response = await browser(who).inject({ method, url });
      expect(response.statusCode).toBe(403);
      expect(response.json()).toEqual({ error: { code: 'forbidden', message: AUTH_MESSAGES.forbidden } });
    }
  });

  it.each(Object.entries(ANALYST_ACTIONS))(
    'cannot %s, even on their own ticket: 403 and the database is unchanged',
    async (endpoint, input) => {
      const basedOn = await latest('INC-1021');
      const before = await databaseFingerprint();
      for (const who of ['susan', 'tatenda'] as const) {
        const response = await browser(who).inject({
          method: 'POST',
          url: `/api/tickets/INC-1021/${endpoint}`,
          payload: { ...input, basedOn },
          headers: json,
        });
        expect(response.statusCode).toBe(403);
        expect(response.json()).toEqual({ error: { code: 'forbidden', message: AUTH_MESSAGES.forbidden } });
      }
      expect(await databaseFingerprint()).toEqual(before);
    },
  );

  it('are refused by the ticket commands too, independently of the HTTP layer', async () => {
    const commands = createTicketCommands({ db, log: { warn: () => {} } });
    const basedOn = await latest('INC-1021');
    await expect(commands.resolveTicket(USERS.susan, 'INC-1021', { ...RESOLUTION, basedOn })).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(commands.assignTicket(USERS.tatenda, 'INC-1021', { analystId: 'AN-101', basedOn })).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(commands.listTickets(USERS.tatenda)).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(commands.getTicketById(USERS.susan, 'INC-1021')).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(commands.listOwnTickets(USERS.tadiwa)).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});

describe('analysts', () => {
  it('work the full lifecycle; the history records the signed-in analyst', async () => {
    const tadiwa = asAnalyst(browser('tadiwa').service);
    await tadiwa.assignTicket('INC-1020', { analystId: 'AN-101' });
    await tadiwa.updateTicketStatus('INC-1020', { status: 'Open', reason: 'Ticket reviewed and accepted by LIS support.' });
    await tadiwa.updateTicketStatus('INC-1020', { status: 'In Progress', reason: REASON });
    await tadiwa.updateTicketPriority('INC-1020', { priority: 'Critical', reason: 'Impact confirmed across the laboratory.' });
    await tadiwa.addInvestigationNote('INC-1020', { title: 'LIS result verified', details: 'Result confirmed as Final in the LIS.' });
    await tadiwa.escalateTicket('INC-1020', ESCALATION);
    await tadiwa.resumeInvestigation('INC-1020', { escalationId: 'INC-1020-X01', reason: 'Interface Team corrected the outbound route.' });
    await tadiwa.resolveTicket('INC-1020', RESOLUTION);
    const closed = await tadiwa.closeTicket('INC-1020', { closureNote: 'Resolution and validation reviewed.' });
    expect(closed).toMatchObject({ status: 'Closed', resolvedBy: 'Tadiwa Chimukoko', closedBy: 'Tadiwa Chimukoko' });

    const { rows } = await db.query<{ actor: string; recorded_by_user_id: string | null; recorded_by_role: string | null }>(
      `SELECT actor, recorded_by_user_id, recorded_by_role FROM activity_events WHERE ticket_id = 'INC-1020' ORDER BY position`,
    );
    expect(rows[0]).toEqual({ actor: expect.any(String), recorded_by_user_id: null, recorded_by_role: null }); // seeded history
    for (const row of rows.slice(1)) expect(row).toEqual({ actor: 'Tadiwa Chimukoko', recorded_by_user_id: 'USR-105', recorded_by_role: 'analyst' });
    const notes = await db.query(`SELECT recorded_by_user_id FROM investigation_notes WHERE ticket_id = 'INC-1020'`);
    const escalations = await db.query(`SELECT recorded_by_user_id FROM escalations WHERE ticket_id = 'INC-1020'`);
    expect([...notes.rows, ...escalations.rows]).toEqual([{ recorded_by_user_id: 'USR-105' }, { recorded_by_user_id: 'USR-105' }]);
  });

  it('see the whole queue and the analyst directory, but not user accounts', async () => {
    const rutendo = browser('rutendo');
    expect(await rutendo.service.listTickets()).toHaveLength(24);
    expect(await rutendo.service.listAnalysts()).toHaveLength(6);
    expect((await rutendo.inject('/api/users')).statusCode).toBe(403);
    expect((await rutendo.inject('/api/my/tickets')).statusCode).toBe(403);
  });

  it('may enter a ticket on behalf of a named requester; the history records who entered it', async () => {
    const ticket = await browser('rutendo').service.createTicket(VALID_DRAFT);
    expect(ticket).toMatchObject({ requester: 'Tafara Madziva', requesterRole: 'Nurse' });
    const { rows } = await db.query(
      `SELECT t.requester_user_id, e.recorded_by_user_id FROM tickets t JOIN activity_events e ON e.ticket_id = t.id WHERE t.id = $1`,
      [ticket.id],
    );
    expect(rows).toEqual([{ requester_user_id: null, recorded_by_user_id: 'USR-101' }]);
  });

  it('are still protected from overwriting each other: one of two simultaneous changes wins', async () => {
    const [tadiwa, rutendo] = [asAnalyst(browser('tadiwa').service), asAnalyst(browser('rutendo').service)];
    const basedOn = await tadiwa.basis('INC-1021');
    const results = await Promise.allSettled([
      tadiwa.updateTicketPriority('INC-1021', { priority: 'Critical', reason: 'Impact confirmed across departments.', basedOn }),
      rutendo.updateTicketPriority('INC-1021', { priority: 'Low', reason: 'Only one clinic is affected today.', basedOn }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(TicketActionError);
    expect(refused.reason.reason).toBe('stale');
    const { rows } = await db.query(`SELECT actor, recorded_by_user_id FROM activity_events WHERE ticket_id = 'INC-1021' AND type = 'priority_changed'`);
    expect(rows).toHaveLength(1);
    expect(['USR-105', 'USR-101']).toContain(rows[0].recorded_by_user_id);
  });
});

describe('administrators', () => {
  it('see user accounts (never credentials), the queue and the directory', async () => {
    const admin = browser('admin');
    const users = await admin.service.listUsers();
    expect(users).toHaveLength(9);
    expect(users.find((u) => u.id === 'USR-105')).toMatchObject({ displayName: 'Tadiwa Chimukoko', role: 'analyst', analystId: 'AN-105', active: true });
    const raw = (await admin.inject('/api/users')).body;
    expect(raw).not.toMatch(/scrypt|password|hash/i);
    expect(await admin.service.listTickets()).toHaveLength(24);
  });

  it('perform workflow actions under their own name', async () => {
    const admin = asAnalyst(browser('admin').service);
    const ticket = await admin.addInvestigationNote('INC-1013', { title: 'Admin review', details: 'Queue reviewed by the support administrator.' });
    expect(ticket.troubleshootingNotes.at(-1)!.author).toBe('Nyasha Sibanda');
    const { rows } = await db.query(
      `SELECT actor, actor_analyst_id, recorded_by_user_id, recorded_by_role FROM activity_events WHERE ticket_id = 'INC-1013' ORDER BY position DESC LIMIT 1`,
    );
    expect(rows[0]).toEqual({ actor: 'Nyasha Sibanda', actor_analyst_id: null, recorded_by_user_id: 'USR-201', recorded_by_role: 'admin' });
  });

  it('cannot bypass the workflow rules', async () => {
    const admin = asAnalyst(browser('admin').service);
    const before = await databaseFingerprint();
    // Resolve a New, unassigned ticket; close an unresolved one; skip straight to Closed.
    await expect(admin.resolveTicket('INC-1020', RESOLUTION)).rejects.toBeInstanceOf(TicketActionError);
    await expect(admin.closeTicket('INC-1013', { closureNote: 'Force close.' })).rejects.toBeInstanceOf(TicketActionError);
    await expect(admin.updateTicketStatus('INC-1013', { status: 'Closed', reason: 'Force close.' })).rejects.toBeInstanceOf(TicketActionError);
    expect(await databaseFingerprint()).toEqual(before);
  });

  it('have no way to edit or delete history: no such endpoints exist', async () => {
    const admin = browser('admin');
    const before = await databaseFingerprint();
    for (const [method, url] of [
      ['DELETE', '/api/tickets/INC-1013'],
      ['DELETE', '/api/tickets/INC-1013/events/INC-1013-E01'],
      ['PUT', '/api/tickets/INC-1013'],
      ['PATCH', '/api/tickets/INC-1013'],
      ['POST', '/api/tickets/INC-1013/reopen'],
      ['POST', '/api/users'],
      ['DELETE', '/api/users/USR-301'],
    ] as const) {
      const body = method === 'DELETE' ? {} : { payload: {}, headers: json };
      expect((await admin.inject({ method, url, ...body })).statusCode).toBe(404);
    }
    expect(await databaseFingerprint()).toEqual(before);
  });
});

describe('requester and analyst together', () => {
  it('a requester sees an analyst’s progress on their ticket, and the analyst sees the requester’s ticket in the queue', async () => {
    const tatenda = browser('tatenda');
    const created = await tatenda.service.createTicket(VALID_DRAFT);

    const tadiwa = asAnalyst(browser('tadiwa').service);
    expect((await tadiwa.listTickets()).map((t) => t.id)).toContain(created.id);
    await tadiwa.assignTicket(created.id, { analystId: 'AN-105' });
    await tadiwa.updateTicketStatus(created.id, { status: 'Open', reason: 'Reviewed and accepted.' });
    await tadiwa.addInvestigationNote(created.id, { title: 'Flowsheet reviewed', details: 'Reproduced the save failure on a test record.' });

    const view = (await tatenda.service.getMyTicket(created.id))!;
    expect(view).toMatchObject({ status: 'Open', assignedAnalyst: { name: 'Tadiwa Chimukoko', role: 'Senior Application Analyst' } });
    expect(view.updates.map((u) => u.message)).toEqual(['Ticket submitted', 'Assigned to Tadiwa Chimukoko', 'Status changed from New to Open']);
  });
});
