import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedTickets } from '../../src/data/tickets';
import { dashboardLoader, ticketDetailAction, ticketDetailLoader, type TicketDetailData } from '../../src/routes/loaders';
import { NOT_SAVED_MESSAGE } from '../../src/services/ticketErrors';
import { calculateDashboardMetrics } from '../../src/utils/ticketMetrics';
import type { Ticket } from '../../src/types/ticket';
import { createStack, resetTestDatabase } from './harness';

/**
 * The route loaders and the ticket page's action, unchanged, running against
 * the real API and database (the application's own ticket service, with
 * `fetch` pointed at the in-process API, signed in as Tadiwa Chimukoko).
 */

const stack = createStack();
beforeAll(() => vi.stubGlobal('fetch', stack.fetch));
afterAll(() => vi.unstubAllGlobals());
beforeEach(resetTestDatabase);

const latest = (t: { activityTimeline: { id: string }[] }) => t.activityTimeline.at(-1)!.id;
const seedBasis = (id: string) => latest(seedTickets.find((t) => t.id === id)!);

const call = (ticketId: string, body: unknown) =>
  ticketDetailAction({
    params: { ticketId },
    request: new Request(`http://test/tickets/${ticketId}`, { method: 'POST', body: JSON.stringify(body) }),
  } as unknown as ActionFunctionArgs);

type SupportView = Extract<TicketDetailData, { view: 'support' }>;
const load = async (ticketId: string) =>
  (await ticketDetailLoader({ params: { ticketId }, request: new Request(`http://test/tickets/${ticketId}`) } as unknown as LoaderFunctionArgs)) as SupportView;
const loadedTicket = async (ticketId: string) => (await load(ticketId)).ticket as Ticket;

describe('loaders', () => {
  it('load the dashboard and ticket page from the database', async () => {
    const dashboard = (await dashboardLoader({ request: new Request('http://test/') } as unknown as LoaderFunctionArgs))!;
    expect(dashboard.tickets).toHaveLength(24);
    expect(calculateDashboardMetrics(dashboard.tickets)).toEqual(calculateDashboardMetrics(seedTickets));

    const detail = await load('INC-1021');
    expect(detail.view).toBe('support');
    expect(detail.ticket?.id).toBe('INC-1021');
    expect(detail.actor).toMatchObject({ id: 'AN-105', name: 'Tadiwa Chimukoko' });
    expect(detail.workload).toEqual({ 'AN-101': 2, 'AN-102': 2, 'AN-103': 3, 'AN-104': 2, 'AN-105': 1, 'AN-106': 2 });
  });

  it('return no ticket for unknown or malformed ids', async () => {
    expect((await load('INC-4040')).ticket).toBeNull();
    expect((await load('not-a-ticket')).ticket).toBeNull();
  });
});

describe('ticketDetailAction', () => {
  it('applies a valid action through the service', async () => {
    const result = await call('INC-1021', {
      intent: 'note',
      input: {
        title: 'Interface queue reviewed',
        details: 'Outbound ORU messages reviewed; comment segment truncated at 200 characters.',
        basedOn: seedBasis('INC-1021'),
      },
    });
    expect(result).toMatchObject({ ok: true, intent: 'note' });
    expect(result.ok && result.ticket.troubleshootingNotes.at(-1)!.title).toBe('Interface queue reviewed');
    expect((await loadedTicket('INC-1021')).troubleshootingNotes.at(-1)!.title).toBe('Interface queue reviewed');
  });

  it('returns field errors from the workflow rules', async () => {
    expect(await call('INC-1021', { intent: 'status', input: { status: 'Closed', reason: '', basedOn: seedBasis('INC-1021') } })).toMatchObject({
      ok: false,
      errors: { status: expect.any(String), reason: expect.any(String) },
    });
  });

  it('returns the stale-form message when the ticket changed after the form was opened', async () => {
    const basis = seedBasis('INC-1021');
    await call('INC-1021', { intent: 'priority', input: { priority: 'Critical', reason: 'Impact confirmed across departments.', basedOn: basis } });
    const result = await call('INC-1021', {
      intent: 'note',
      input: { title: 'Interface queue reviewed', details: 'Outbound ORU messages reviewed in the engine.', basedOn: basis },
    });
    expect(result).toEqual({ ok: false, errors: { form: expect.stringContaining('This ticket changed after this form was opened') } });
  });

  it.each([
    ['an unknown intent (reopen is not offered)', { intent: 'reopen', input: {} }],
    ['a missing intent', { input: {} }],
    ['a non-object body', 'assign'],
  ])('refuses %s', async (_, body) => {
    expect(await call('INC-1021', body)).toEqual({ ok: false, errors: { form: 'This action is not available.' } });
  });

  it('reports an unknown ticket', async () => {
    expect(await call('INC-4040', { intent: 'assign', input: { analystId: 'AN-101', basedOn: 'INC-4040-E01' } })).toEqual({
      ok: false,
      errors: { form: 'Ticket INC-4040 was not found.' },
    });
  });

  it('says the change was not saved when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    try {
      expect(await call('INC-1021', { intent: 'assign', input: { analystId: 'AN-101', basedOn: seedBasis('INC-1021') } })).toEqual({
        ok: false,
        errors: { form: NOT_SAVED_MESSAGE },
        unavailable: true,
      });
    } finally {
      vi.stubGlobal('fetch', stack.fetch);
    }
  });
});

describe('ticketDetailAction: escalation', () => {
  it('escalates and resumes through the escalate and resume intents', async () => {
    const escalated = await call('INC-1022', {
      intent: 'escalate',
      input: {
        destination: 'Vendor Support',
        reason: 'Auto-verification rules hold every panel after the vendor update.',
        notes: 'Rules reviewed and compared with the pre-update export; behavior reproduces on the test system.',
        reference: 'VND-88213',
        basedOn: seedBasis('INC-1022'),
      },
    });
    expect(escalated).toMatchObject({ ok: true, intent: 'escalate', ticket: { status: 'Escalated' } });

    const resumed = await call('INC-1022', {
      intent: 'resume',
      input: {
        escalationId: 'INC-1022-X01',
        reason: 'Vendor supplied a corrected rule set; resuming validation.',
        basedOn: escalated.ok ? latest(escalated.ticket) : '',
      },
    });
    expect(resumed).toMatchObject({ ok: true, intent: 'resume', ticket: { status: 'In Progress' } });
  });

  it('returns field errors for an invalid escalation', async () => {
    expect(await call('INC-1020', { intent: 'escalate', input: { destination: 'Help Desk', basedOn: seedBasis('INC-1020') } })).toMatchObject({
      ok: false,
      errors: { destination: expect.any(String), reason: expect.any(String), notes: expect.any(String) },
    });
  });
});

describe('ticketDetailAction: resolution and closure', () => {
  it('resolves and closes through the resolve and close intents', async () => {
    const resolved = await call('INC-1018', {
      intent: 'resolve',
      input: {
        rootCause: 'The report query filtered on a retired ED location code.',
        resolutionSummary: 'Updated the report query to use the current ED location codes.',
        validationPerformed: 'Compared the corrected report with order counts for two synthetic days; totals matched.',
        basedOn: seedBasis('INC-1018'),
      },
    });
    expect(resolved).toMatchObject({ ok: true, intent: 'resolve', ticket: { status: 'Resolved' } });
    const closed = await call('INC-1018', {
      intent: 'close',
      input: { closureNote: 'Report owner confirmed the corrected totals.', basedOn: resolved.ok ? latest(resolved.ticket) : '' },
    });
    expect(closed).toMatchObject({ ok: true, intent: 'close', ticket: { status: 'Closed' } });
  });
});
