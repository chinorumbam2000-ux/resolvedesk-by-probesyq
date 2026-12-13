import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTickets } from '../data/tickets';
import { AuthenticationRequiredError, PermissionDeniedError, TicketActionError, TicketValidationError } from '../services/ticketErrors';
import { latestEventId } from '../utils/ticketWorkflow';
import { createDemoTicketService, DEMO_PERSONAS, type RoleStorage } from './demoTicketService';
import { GUIDED_INCIDENT, guidedStopFor } from './guidedIncident';
import routerSource from '../routes/router.tsx?raw';
import viteConfigSource from '../../vite.config.ts?raw';

const memory = (): RoleStorage & { values: Map<string, string> } => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
};

const NOW = new Date('2026-12-07T15:00:00Z');
const make = (storage: RoleStorage = memory()) => createDemoTicketService({ storage, now: () => NOW });

const draft = {
  title: 'Reference lab results not filing to chart',
  description: 'Send-out results from the reference laboratory have not appeared in the EHR since this morning.',
  requesterName: 'Ruramai Chidzivo',
  requesterRole: 'Other',
  requesterRoleOther: 'Clinic Coordinator',
  department: 'Laboratory',
  application: 'LIS',
  module: 'Instrument Interfaces',
  category: 'LIS',
  priority: 'Medium',
  impactScope: 'Single Department',
  patientCareImpact: 'yes',
  impactDescription: 'Clinic staff are calling the laboratory for results.',
};

describe('static recruiter demo ticket service', () => {
  // The demo has no API: any network request is a failure.
  const fetchSpy = vi.fn(() => Promise.reject(new Error('The demo must not make network requests.')));
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('has no session until a role is chosen, and then answers as that persona', async () => {
    const service = make();
    expect(await service.getSession()).toBeNull();
    await expect(service.listTickets()).rejects.toBeInstanceOf(AuthenticationRequiredError);

    const user = await service.chooseRole('analyst');
    expect(user).toMatchObject({ id: DEMO_PERSONAS.analyst, displayName: 'Tadiwa Chimukoko', role: 'analyst', analystId: 'AN-105' });
    expect(await service.getSession()).toEqual(user);
  });

  it('keeps the chosen role across a reload (storage), but not the data', async () => {
    const storage = memory();
    const first = make(storage);
    await first.chooseRole('requester');
    await first.createTicket(draft);
    expect(await first.listMyTickets()).toHaveLength(2);

    const reloaded = make(storage);
    expect((await reloaded.getSession())?.displayName).toBe('Susan Garande');
    expect((await reloaded.listMyTickets()).map((t) => t.id)).toEqual(['INC-1021']);
  });

  it('ignores an unknown stored role and works without usable storage', async () => {
    const storage = memory();
    storage.setItem('resolvedesk.demo.role', 'superuser');
    expect(await make(storage).getSession()).toBeNull();

    const broken: RoleStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const service = make(broken);
    expect(await service.getSession()).toBeNull();
    expect((await service.chooseRole('admin')).displayName).toBe('Nyasha Sibanda');
    await service.signOut();
    expect(await service.getSession()).toBeNull();
  });

  it('serves the full synthetic dataset to the support team, as copies', async () => {
    const service = make();
    await service.chooseRole('analyst');
    const tickets = await service.listTickets();
    expect(tickets.map((t) => t.id)).toEqual(seedTickets.map((t) => t.id).sort());
    expect(new Set(tickets.map((t) => t.status))).toEqual(new Set(['New', 'Open', 'In Progress', 'Pending', 'Escalated', 'Resolved', 'Closed']));
    expect(await service.listAnalysts()).toHaveLength(6);

    tickets[0].title = 'Changed by the caller';
    expect((await service.getTicketById(tickets[0].id))?.title).not.toBe('Changed by the caller');
    expect(await service.getTicketById('INC-9999')).toBeNull();
  });

  it('applies analyst actions with the shared workflow rules, actor and stale-form check', async () => {
    const service = make();
    await service.chooseRole('analyst');
    const ticket = (await service.getTicketById('INC-1008'))!;
    const escalationId = ticket.escalations.at(-1)!.id;
    const basedOn = latestEventId(ticket);

    // The workflow rule refuses an action the status does not allow.
    await expect(
      service.resolveTicket('INC-1008', { rootCause: 'x', resolutionSummary: 'y', validationPerformed: 'z', basedOn }),
    ).rejects.toMatchObject({ reason: 'rejected' });
    // A form must say which state it was based on, and not an older one.
    await expect(service.resumeInvestigation('INC-1008', { escalationId, reason: 'Mapping change deployed.' })).rejects.toBeInstanceOf(
      TicketActionError,
    );
    await expect(
      service.resumeInvestigation('INC-1008', { escalationId, reason: 'Mapping change deployed.', basedOn: 'EV-OLD' }),
    ).rejects.toMatchObject({ reason: 'stale' });

    const resumed = await service.resumeInvestigation('INC-1008', { escalationId, reason: 'Mapping change deployed.', basedOn });
    expect(resumed.status).toBe('In Progress');
    expect(resumed.activityTimeline.at(-1)).toMatchObject({ actor: 'Tadiwa Chimukoko' });
    expect(resumed.activityTimeline.at(-1)?.timestamp).toBe(NOW.toISOString());
    expect((await service.getTicketById('INC-1008'))?.status).toBe('In Progress');

    // The same form again is now stale.
    await expect(
      service.resumeInvestigation('INC-1008', { escalationId, reason: 'Mapping change deployed.', basedOn }),
    ).rejects.toBeInstanceOf(TicketActionError);
    await expect(service.addInvestigationNote('INC-9999', { title: 'a', details: 'b', basedOn })).rejects.toMatchObject({ reason: 'not_found' });
  });

  it('records an administrator by the account, and enforces roles like the API', async () => {
    const service = make();
    await service.chooseRole('admin');
    const ticket = (await service.getTicketById('INC-1021'))!;
    const noted = await service.addInvestigationNote('INC-1021', { title: 'Reviewed', details: 'Checked the comment field mapping on the outbound route.', basedOn: latestEventId(ticket) });
    expect(noted.troubleshootingNotes.at(-1)).toMatchObject({ author: 'Nyasha Sibanda', title: 'Reviewed' });
    expect(noted.activityTimeline.at(-1)).toMatchObject({ actor: 'Nyasha Sibanda' });

    const users = await service.listUsers();
    expect(users).toHaveLength(9);
    expect(users.map((u) => u.role)).toEqual([...users.map((u) => u.role)].sort());
    expect(users.every((u) => u.active && !('password' in u) && !('passwordHash' in u))).toBe(true);

    await service.chooseRole('analyst');
    await expect(service.listUsers()).rejects.toBeInstanceOf(PermissionDeniedError);
    await service.chooseRole('requester');
    await expect(service.listTickets()).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(service.getTicketById('INC-1021')).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(service.addInvestigationNote('INC-1021', { title: 'a', details: 'b', basedOn: 'x' })).rejects.toBeInstanceOf(PermissionDeniedError);
  });

  it('shows a requester only their own tickets, through the requester view', async () => {
    const service = make();
    await service.chooseRole('requester');
    const mine = await service.listMyTickets();
    expect(mine.map((t) => t.id)).toEqual(['INC-1021']);
    expect(mine[0]).not.toHaveProperty('troubleshootingNotes');
    expect((await service.getMyTicket('INC-1021'))?.id).toBe('INC-1021');
    await expect(service.getMyTicket('INC-1001')).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(await service.getMyTicket('INC-9999')).toBeNull();
  });

  it('creates tickets with the shared intake rules; a requester submits as themself', async () => {
    const service = make();
    await service.chooseRole('requester');
    await expect(service.createTicket({ ...draft, title: '' })).rejects.toBeInstanceOf(TicketValidationError);

    const created = await service.createTicket(draft);
    expect(created).toMatchObject({
      id: 'INC-1025',
      status: 'New',
      assignedAnalystId: null,
      requester: 'Susan Garande',
      requesterRole: 'Laboratory Client Services Representative',
    });
    expect((await service.listMyTickets()).map((t) => t.id)).toEqual(['INC-1021', 'INC-1025']);

    // Support staff see it in the same session, and may enter a ticket for someone else.
    await service.chooseRole('analyst');
    expect((await service.listTickets()).at(-1)?.id).toBe('INC-1025');
    const onBehalf = await service.createTicket(draft);
    expect(onBehalf).toMatchObject({ id: 'INC-1026', requester: 'Ruramai Chidzivo', requesterRole: 'Clinic Coordinator' });
  });

  it('Reset Demo restores the seed data and keeps the role', async () => {
    const service = make();
    await service.chooseRole('analyst');
    const ticket = (await service.getTicketById('INC-1008'))!;
    await service.resumeInvestigation('INC-1008', { escalationId: ticket.escalations.at(-1)!.id, reason: 'Mapping change deployed; resuming.', basedOn: latestEventId(ticket) });
    await service.createTicket(draft);

    service.reset();
    expect((await service.getTicketById('INC-1008'))?.status).toBe('Escalated');
    expect(await service.listTickets()).toHaveLength(seedTickets.length);
    expect((await service.getSession())?.role).toBe('analyst');
  });

  it('signIn is not offered: the demo has no passwords', async () => {
    const result = await make().signIn();
    expect(result.ok).toBe(false);
  });
});

describe('guided incident', () => {
  it('points at seeded tickets in the documented order', () => {
    const ids = GUIDED_INCIDENT.stops.map((s) => s.ticketId);
    expect(ids).toEqual(['INC-1001', 'INC-1005', 'INC-1008']);
    const byId = new Map(seedTickets.map((t) => [t.id, t]));
    expect(byId.get('INC-1001')).toMatchObject({ status: 'Closed', category: 'Interface / HL7' });
    expect(byId.get('INC-1005')?.escalations.length).toBeGreaterThan(0);
    expect(byId.get('INC-1008')).toMatchObject({ status: 'Escalated' });
    expect(byId.get('INC-1008')?.escalations.at(-1)?.destination).toBe('Interface Team');
  });

  it('finds the stop for a ticket path', () => {
    expect(guidedStopFor('/tickets/INC-1005')?.index).toBe(1);
    expect(guidedStopFor('/tickets/INC-1002')).toBeNull();
    expect(guidedStopFor('/tickets')).toBeNull();
  });
});

describe('demo build configuration', () => {
  it('is a separate Vite mode with the GitHub Pages base path; the full app stays on browser routing', () => {
    expect(viteConfigSource).toContain("const DEMO_BASE = '/resolvedesk-by-probesyq/'");
    expect(viteConfigSource).toContain("base: demo ? DEMO_BASE : '/'");
    expect(routerSource).toContain('IS_DEMO ? createHashRouter : createBrowserRouter');
  });
});
