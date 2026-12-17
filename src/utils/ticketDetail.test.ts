import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import { formatDuration } from './format';
import { analysts as directory } from '../data/analysts';
import { escalateTicket, resumeInvestigation, type ActionContext } from './ticketWorkflow';
import {
  asSentence,
  createQueueLinkState,
  describeEscalations,
  describePerson,
  eventLabel,
  getQueueReturnPath,
  getResolutionDurationMs,
  getValidationEvent,
  groupEventsByDay,
  shouldShowActor,
} from './ticketDetail';
import { EMPTY_QUERY } from './ticketQuery';

const ticket = (id: string) => seedTickets.find((t) => t.id === id)!;

describe('groupEventsByDay', () => {
  it('groups by facility calendar day, oldest first, keeping every event', () => {
    const t = ticket('INC-1001'); // created 11/18, closed 11/19
    const days = groupEventsByDay(t.activityTimeline);
    expect(days.map((d) => d.key)).toEqual(['2026-11-18', '2026-11-19']);
    expect(days[0].label).toBe('Wednesday, Nov 18, 2026');
    expect(days.flatMap((d) => d.events)).toEqual(t.activityTimeline);
  });

  it('uses facility time, not UTC, for day boundaries', () => {
    // 02:47 EST on 11/26 is 07:47 UTC the same day; 20:00 EST is 01:00 UTC the next day.
    const late = { ...ticket('INC-1005').activityTimeline[0], timestamp: '2026-11-26T20:00:00-05:00' };
    expect(groupEventsByDay([late])[0].key).toBe('2026-11-26');
  });

  it('returns no days for an empty history', () => {
    expect(groupEventsByDay([])).toEqual([]);
  });
});

describe('describePerson', () => {
  it('adds the role for support analysts', () => {
    expect(describePerson('Farai Chikowore', analysts)).toBe('Farai Chikowore, Interface Analyst');
  });
  it('leaves requesters and unknown names unchanged', () => {
    expect(describePerson('Rumbidzai Chirenje', analysts)).toBe('Rumbidzai Chirenje');
  });
});

describe('shouldShowActor', () => {
  it('hides the actor when the message already names them', () => {
    const t = ticket('INC-1001');
    expect(shouldShowActor(t.activityTimeline.find((e) => e.type === 'created')!)).toBe(false);
    expect(shouldShowActor(t.activityTimeline.find((e) => e.type === 'resolved')!)).toBe(false);
    expect(shouldShowActor(t.activityTimeline.find((e) => e.type === 'note_added')!)).toBe(true);
  });
});

describe('outcome helpers', () => {
  it('computes time to resolution only for resolved tickets', () => {
    expect(formatDuration(getResolutionDurationMs(ticket('INC-1001'))!)).toBe('51m');
    expect(formatDuration(getResolutionDurationMs(ticket('INC-1005'))!)).toBe('2h 11m');
    expect(getResolutionDurationMs(ticket('INC-1011'))).toBeNull();
  });

  it('finds the recorded validation event, and none for unresolved tickets', () => {
    expect(getValidationEvent(ticket('INC-1001'))?.timestamp).toBe('2026-11-18T09:50:00-05:00');
    expect(getValidationEvent(ticket('INC-1003'))?.timestamp).toBe('2026-12-05T07:30:00-05:00');
    expect(getValidationEvent(ticket('INC-1020'))).toBeUndefined();
  });
});

describe('getQueueReturnPath', () => {
  it('returns to the plain queue when no view was saved', () => {
    for (const state of [undefined, null, 'text', 42, {}, { queueSearch: 7 }]) {
      expect(getQueueReturnPath(state, analysts)).toEqual({ path: '/tickets', hasSavedView: false });
    }
  });

  it('restores the filtered queue the ticket was opened from', () => {
    const state = createQueueLinkState({ ...EMPTY_QUERY, search: 'lab', status: 'In Progress', priority: 'High' });
    expect(getQueueReturnPath(state, analysts)).toEqual({
      path: '/tickets?search=lab&status=in-progress&priority=high',
      hasSavedView: true,
    });
  });

  it('sanitizes tampered or stale saved views', () => {
    const result = getQueueReturnPath({ queueSearch: 'status=bogus&priority=HIGH&evil=<script>&sort=drop' }, analysts);
    expect(result).toEqual({ path: '/tickets?priority=high', hasSavedView: true });
  });
});

describe('escalation history', () => {
  const ctx: ActionContext = { actor: directory[4], analysts: directory, now: new Date('2026-12-05T17:00:00Z') };
  const later: ActionContext = { ...ctx, now: new Date('2026-12-05T18:30:00Z') };
  const input = {
    destination: 'Infrastructure Team',
    reason: 'Interface listener unreachable from the application server.',
    notes: 'Application checks complete; outbound messages queue at the listener connection.',
  };
  const done = <T,>(result: { ok: true; ticket: T } | { ok: false }) => {
    if (!result.ok) throw new Error('fixture invalid');
    return result.ticket;
  };

  it('marks only the open escalation as awaiting response', () => {
    expect(describeEscalations(ticket('INC-1011')).map((e) => [e.escalation.destination, e.active, e.returned])).toEqual([
      ['Vendor Support', true, null],
    ]);
    expect(describeEscalations(ticket('INC-1013'))).toEqual([]);
  });

  it('records when and by whom a seeded escalation was returned from', () => {
    const [entry] = describeEscalations(ticket('INC-1005'));
    expect(entry.active).toBe(false);
    expect(entry.returned).toEqual({ at: expect.any(String), by: 'Farai Chikowore' });
  });

  it('keeps earlier escalations as history after a return and a second escalation', () => {
    const first = done(escalateTicket(ticket('INC-1013'), input, ctx));
    expect(describeEscalations(first).map((e) => e.active)).toEqual([true]);

    const resumed = done(resumeInvestigation(first, { escalationId: 'INC-1013-X01', reason: 'Listener restored; resuming validation.' }, later));
    expect(describeEscalations(resumed)).toEqual([
      { escalation: first.escalations[0], active: false, returned: { at: '2026-12-05T18:30:00.000Z', by: 'Tadiwa Chimukoko' } },
    ]);

    const second = done(escalateTicket(resumed, { ...input, destination: 'Vendor Support' }, later));
    expect(describeEscalations(second).map((e) => [e.escalation.destination, e.active, Boolean(e.returned)])).toEqual([
      ['Infrastructure Team', false, true],
      ['Vendor Support', true, false],
    ]);
  });

  it('labels a return from escalation in the timeline', () => {
    const returned = ticket('INC-1005').activityTimeline.find((e) => e.change?.from === 'Escalated')!;
    expect(eventLabel(returned)).toBe('Investigation resumed');
    expect(returned.message).toContain('after the Infrastructure Team escalation');
  });

  it('presents fragment and sentence reasons alike', () => {
    expect(asSentence('procedure code table changed')).toBe('Procedure code table changed.');
    expect(asSentence('Listener down. Review needed.')).toBe('Listener down. Review needed.');
    expect(asSentence('Is the route active?')).toBe('Is the route active?');
  });
});
