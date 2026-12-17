import type { ActionFunctionArgs, ShouldRevalidateFunctionArgs } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seedTickets } from '../data/tickets';
import { NOT_SAVED_MESSAGE } from '../services/ticketErrors';
import { eventLabel } from '../utils/ticketDetail';
import { countActiveByAnalyst } from '../utils/ticketMetrics';
import { SESSION_ENDED_FORM_MESSAGE, shouldRevalidateTicketDetail, ticketDetailAction } from './loaders';
import { onSessionEnded } from '../auth/session';

// Route behavior that needs no API. The same action against the real API and
// database is covered by server/test/loaders.db.test.ts.

const call = (ticketId: string, body: unknown) =>
  ticketDetailAction({
    params: { ticketId },
    request: new Request(`http://test/tickets/${ticketId}`, { method: 'POST', body: JSON.stringify(body) }),
  } as unknown as ActionFunctionArgs);

afterEach(() => vi.unstubAllGlobals());

describe('ticketDetailAction', () => {
  it.each([
    ['an unknown intent (reopen is not offered)', { intent: 'reopen', input: {} }],
    ['a missing intent', { input: {} }],
    ['a non-object body', 'assign'],
  ])('refuses %s without calling the API', async (_, body) => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await call('INC-1021', body)).toEqual({ ok: false, errors: { form: 'This action is not available.' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the action to its own endpoint as JSON', async () => {
    const fetch = vi.fn(async () => Response.json({ ticket: seedTickets[20] }));
    vi.stubGlobal('fetch', fetch);
    const input = { analystId: 'AN-101', basedOn: 'INC-1021-E01' };
    expect(await call('INC-1021', { intent: 'assign', input })).toMatchObject({ ok: true, intent: 'assign' });
    expect(fetch).toHaveBeenCalledWith('/api/tickets/INC-1021/assignment', expect.objectContaining({ method: 'POST', body: JSON.stringify(input) }));
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the database is unavailable', async () => Response.json({ error: { code: 'unavailable', message: 'x' } }, { status: 503 })],
    ['the server fails', async () => Response.json({ error: { code: 'internal_error', message: 'x' } }, { status: 500 })],
    ['the response is not JSON', async () => new Response('<html>Bad gateway</html>', { status: 502 })],
  ])('says the change was not saved when %s', async (_, fetch) => {
    vi.stubGlobal('fetch', fetch);
    expect(await call('INC-1021', { intent: 'note', input: { title: 'x', details: 'y', basedOn: 'INC-1021-E01' } })).toEqual({
      ok: false,
      errors: { form: NOT_SAVED_MESSAGE },
      unavailable: true,
    });
  });
});

describe('shouldRevalidateTicketDetail', () => {
  const args = (actionResult: unknown) => ({ actionResult, defaultShouldRevalidate: true }) as unknown as ShouldRevalidateFunctionArgs;

  it('reloads after a saved or refused action, so the page shows the latest state', () => {
    expect(shouldRevalidateTicketDetail(args({ ok: true }))).toBe(true);
    expect(shouldRevalidateTicketDetail(args({ ok: false, errors: { form: 'This ticket changed after this form was opened.' } }))).toBe(true);
  });

  it('keeps the page as it is when the API could not be reached', () => {
    expect(shouldRevalidateTicketDetail(args({ ok: false, errors: { form: NOT_SAVED_MESSAGE }, unavailable: true }))).toBe(false);
  });
});

describe('detail helpers', () => {
  it('labels reassignments distinctly from first assignments', () => {
    const assigned = seedTickets[0].activityTimeline.find((e) => e.type === 'assigned')!;
    expect(eventLabel(assigned)).toBe('Assignment');
    expect(eventLabel({ ...assigned, change: { from: 'Rutendo Moyo', to: 'Farai Chikowore' } })).toBe('Reassignment');
  });

  it('counts active tickets per analyst for assignment decisions', () => {
    expect(countActiveByAnalyst(seedTickets)).toEqual({ 'AN-101': 2, 'AN-102': 2, 'AN-103': 3, 'AN-104': 2, 'AN-105': 1, 'AN-106': 2 });
  });
});

describe('ticketDetailAction and the session', () => {
  it('keeps the form open and asks the user to sign in again when the session has ended', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { code: 'unauthenticated', message: 'Sign in to continue.' } }, { status: 401 })));
    const ended = vi.fn();
    const stop = onSessionEnded(ended);
    try {
      const result = await call('INC-1021', { intent: 'assign', input: { analystId: 'AN-101', basedOn: 'INC-1021-E02' } });
      expect(result).toEqual({ ok: false, errors: { form: SESSION_ENDED_FORM_MESSAGE }, unauthenticated: true });
      expect(ended).toHaveBeenCalledTimes(1);
      expect(shouldRevalidateTicketDetail({ actionResult: result, defaultShouldRevalidate: true } as unknown as ShouldRevalidateFunctionArgs)).toBe(false);
    } finally {
      stop();
    }
  });

  it('reports a refused permission without revealing the rules', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { code: 'forbidden', message: 'x' } }, { status: 403 })));
    expect(await call('INC-1021', { intent: 'resolve', input: { basedOn: 'INC-1021-E02' } })).toEqual({
      ok: false,
      errors: { form: 'You do not have permission to perform this action.' },
    });
  });
});
