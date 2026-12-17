import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTickets } from '../data/tickets';
import { AuthenticationRequiredError, PermissionDeniedError, TicketActionError, TicketValidationError } from '../services/ticketErrors';
import { latestEventId } from '../utils/ticketWorkflow';
import { createDemoTicketService, DEMO_PERSONAS, type RoleStorage } from './demoTicketService';
import { SIMULATIONS } from './simulations/definitions';
import { ticketSeeds } from '../data/tickets';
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

describe('guided support simulations', () => {
  const analyst = async () => {
    const service = make();
    await service.chooseRole('analyst');
    return service;
  };
  const basedOn = async (service: ReturnType<typeof make>, id: string) => latestEventId((await service.getTicketById(id))!);
  const note = async (service: ReturnType<typeof make>, id: string, title: string) =>
    service.addInvestigationNote(id, { title, details: 'Synthetic note recorded during the guided simulation.', basedOn: await basedOn(service, id) });
  const resolve = async (service: ReturnType<typeof make>, id: string, validationPerformed = 'Synthetic test result reached the LIS with the expected codes; no duplicates.') =>
    service.resolveTicket(id, {
      rootCause: 'Middleware update reset its LIS connection settings.',
      resolutionSummary: 'Vendor restored the connection settings and the queue was released in order.',
      validationPerformed,
      basedOn: await basedOn(service, id),
    });
  const refusal = async (promise: Promise<unknown>) => {
    const error = await promise.then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(TicketActionError);
    return (error as TicketActionError).errors.form ?? '';
  };

  it('replays seeded laboratory tickets that exist, from a point before their resolution', () => {
    expect(SIMULATIONS.length).toBeGreaterThanOrEqual(4);
    expect(SIMULATIONS.length).toBeLessThanOrEqual(6);
    expect(new Set(SIMULATIONS.map((s) => s.ticketId)).size).toBe(SIMULATIONS.length);
    for (const sim of SIMULATIONS) {
      const seed = ticketSeeds.find((t) => t.id === sim.ticketId)!;
      expect(seed).toBeDefined();
      expect(sim.startAfterSteps).toBeGreaterThan(0);
      expect(sim.startAfterSteps).toBeLessThanOrEqual(seed.steps?.length ?? 0);
      expect(sim.evidence.length).toBeGreaterThanOrEqual(3);
      expect(Boolean(sim.escalation) !== Boolean(sim.noEscalation)).toBe(true);
    }
    expect(SIMULATIONS.some((s) => s.escalation) && SIMULATIONS.some((s) => !s.escalation)).toBe(true);
  });

  it('lists every simulation as not started, for the support team only', async () => {
    const service = await analyst();
    expect(service.listSimulations().map((s) => s.status)).toEqual(SIMULATIONS.map(() => 'not_started'));
    await service.chooseRole('admin');
    expect(service.listSimulations()).toHaveLength(SIMULATIONS.length);
    await service.chooseRole('requester');
    expect(() => service.listSimulations()).toThrow(PermissionDeniedError);
    expect(() => service.startSimulation('INC-1015')).toThrow(PermissionDeniedError);
    expect(() => service.getSimulation('INC-1015')).toThrow(PermissionDeniedError);
  });

  it('starts by replaying the ticket from its early steps, leaving other tickets untouched', async () => {
    const service = await analyst();
    service.startSimulation('INC-1015');
    const ticket = (await service.getTicketById('INC-1015'))!;
    expect(ticket).toMatchObject({ status: 'In Progress', rootCause: null, troubleshootingNotes: [], escalations: [] });
    // The analyst takes the ticket through the normal assignment rule, and the replay is set just before now.
    expect(ticket).toMatchObject({ assignedAnalystId: 'AN-105', updatedAt: NOW.toISOString() });
    expect(ticket.activityTimeline.at(-1)).toMatchObject({ type: 'assigned', actor: 'Tadiwa Chimukoko' });
    const reported = NOW.getTime() - Date.parse(ticket.createdAt);
    expect(reported).toBeGreaterThan(0);
    expect(reported).toBeLessThan(60 * 60_000);
    expect(service.getSimulation('INC-1015')?.view).toMatchObject({ status: 'in_progress', evidence: [], impact: { state: 'active' } });
    expect(await service.getTicketById('INC-1001')).toEqual(seedTickets.find((t) => t.id === 'INC-1001'));
    expect(service.getSimulation('INC-1001')?.view).toBeNull();
  });

  it('reveals evidence one check at a time and will not skip to the next step', async () => {
    const service = await analyst();
    service.startSimulation('INC-1015');
    const sim = SIMULATIONS.find((s) => s.ticketId === 'INC-1015')!;
    for (let i = 1; i <= sim.evidence.length; i++) {
      service.advanceSimulation('INC-1015');
      expect(service.getSimulation('INC-1015')?.view?.evidence).toHaveLength(i);
    }
    expect(() => service.advanceSimulation('INC-1015')).toThrow(/Record your findings/);
    expect(service.getSimulation('INC-1015')?.view?.current?.id).toBe('findings');
  });

  it('refuses to resolve, escalate early, or escalate to the wrong team; the workflow rules still apply', async () => {
    const service = await analyst();
    service.startSimulation('INC-1015');
    expect(await refusal(resolve(service, 'INC-1015'))).toMatch(/Guided simulation/);
    const escalate = async (destination: string) =>
      service.escalateTicket('INC-1015', { destination, reason: 'Middleware vendor needed.', notes: 'Analyzers sending; middleware holding results.', basedOn: await basedOn(service, 'INC-1015') });
    expect(await refusal(escalate('Vendor Support'))).toMatch(/first, follow the evidence/);
    for (let i = 0; i < 4; i++) service.advanceSimulation('INC-1015');
    await note(service, 'INC-1015', 'Failure located');
    expect(await refusal(escalate('Infrastructure Team'))).toMatch(/evidence points to Vendor Support/);
    expect((await service.getTicketById('INC-1015'))!.escalations).toHaveLength(0);
  });

  it('works the flagship case end to end: escalation, response, validation, recovery, closure', async () => {
    const service = await analyst();
    service.startSimulation('INC-1015');
    const view = () => service.getSimulation('INC-1015')!.view!;
    for (let i = 0; i < 4; i++) service.advanceSimulation('INC-1015');
    await note(service, 'INC-1015', 'Failure located');
    expect(view().impact.state).toBe('stabilized');

    await service.escalateTicket('INC-1015', {
      destination: 'Vendor Support',
      reason: 'Middleware settings changed by the update.',
      notes: 'Analyzers sending; middleware holding results; connection refused.',
      basedOn: await basedOn(service, 'INC-1015'),
    });
    const escalationId = (await service.getTicketById('INC-1015'))!.escalations.at(-1)!.id;
    const resume = async () =>
      service.resumeInvestigation('INC-1015', { escalationId, reason: 'Vendor restored the connection settings.', basedOn: await basedOn(service, 'INC-1015') });
    expect(await refusal(resume())).toMatch(/has not responded yet/);
    service.advanceSimulation('INC-1015'); // the vendor's response
    expect(view().impact.state).toBe('recovering');
    await resume();
    await note(service, 'INC-1015', 'Correction recorded');

    // Validation is required by the shared workflow rule, simulation or not.
    expect(await refusal(resolve(service, 'INC-1015', ''))).toBeDefined();
    await resolve(service, 'INC-1015');
    const close = async () => service.closeTicket('INC-1015', { closureNote: 'Reviewed with hematology.', basedOn: await basedOn(service, 'INC-1015') });
    expect(await refusal(close())).toMatch(/confirm operational recovery/);
    expect(view().impact.state).toBe('recovering');

    service.advanceSimulation('INC-1015'); // the department confirms recovery
    expect(view().impact).toMatchObject({ state: 'restored', workaroundActive: false });
    await close();
    expect(view().status).toBe('completed');
    expect(view().progression.map((p) => p.to)).toEqual(['Escalated', 'In Progress', 'Resolved', 'Closed']);
    expect(service.listSimulations().find((s) => s.definition.ticketId === 'INC-1015')?.status).toBe('completed');
  });

  it('a case without escalation starts Open, refuses escalation, and needs the investigation started first', async () => {
    const service = await analyst();
    service.startSimulation('INC-1006');
    expect((await service.getTicketById('INC-1006'))!.status).toBe('Open');
    expect(() => service.advanceSimulation('INC-1006')).toThrow(/Start the investigation/);
    await service.updateTicketStatus('INC-1006', { status: 'In Progress', reason: 'Starting the investigation.', basedOn: await basedOn(service, 'INC-1006') });
    service.advanceSimulation('INC-1006');
    expect(
      await refusal(
        service.escalateTicket('INC-1006', { destination: 'Interface Team', reason: 'Order mapping review.', notes: 'Checking the order interface mapping.', basedOn: await basedOn(service, 'INC-1006') }),
      ),
    ).toMatch(/does not need another team/);
  });

  it('keeps simulations separate, restarts cleanly, and Reset Demo restores everything', async () => {
    const service = await analyst();
    service.startSimulation('INC-1015');
    service.startSimulation('INC-1020');
    service.advanceSimulation('INC-1015');
    expect(service.getSimulation('INC-1020')?.view?.evidence).toHaveLength(0);
    service.startSimulation('INC-1015');
    expect(service.getSimulation('INC-1015')?.view?.evidence).toHaveLength(0);
    service.reset();
    expect(service.listSimulations().every((s) => s.status === 'not_started')).toBe(true);
    expect(await service.getTicketById('INC-1015')).toEqual(seedTickets.find((t) => t.id === 'INC-1015'));
  });

  it('records the simulation as ordinary ticket history by the signed-in persona', async () => {
    const service = await analyst();
    service.startSimulation('INC-1014');
    for (let i = 0; i < 4; i++) service.advanceSimulation('INC-1014');
    const ticket = await note(service, 'INC-1014', 'Final never sent');
    expect(ticket.activityTimeline.at(-1)).toMatchObject({ type: 'note_added', actor: 'Tadiwa Chimukoko' });
  });
});

describe('demo build configuration', () => {
  it('is a separate Vite mode with the GitHub Pages base path; the full app stays on browser routing', () => {
    expect(viteConfigSource).toContain("const DEMO_BASE = '/resolvedesk-by-probesyq/'");
    expect(viteConfigSource).toContain("base: demo ? DEMO_BASE : '/'");
    expect(routerSource).toContain('IS_DEMO ? createHashRouter : createBrowserRouter');
  });
});
