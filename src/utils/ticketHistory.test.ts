import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import type { Ticket } from '../types/ticket';
import { isLaterStateOf } from './ticketHistory';
import { addInvestigationNote, closeTicket, latestEventId } from './ticketWorkflow';

const ctx = { actor: analysts[4], analysts, now: new Date('2026-12-05T16:42:00Z') };
const find = (id: string) => structuredClone(seedTickets.find((t) => t.id === id)!);
const ok = (result: { ok: boolean; ticket?: Ticket }) => (result as { ticket: Ticket }).ticket;

describe('isLaterStateOf', () => {
  it('accepts the same state and states produced by workflow actions', () => {
    const original = find('INC-1013');
    expect(isLaterStateOf(original, original)).toBe(true);
    const noted = ok(addInvestigationNote(original, { title: 'Queue reviewed', details: 'Outbound queue reviewed; messages held.' }, ctx));
    expect(isLaterStateOf(original, noted)).toBe(true);
  });

  it('rejects changed intake details', () => {
    const original = find('INC-1013');
    expect(isLaterStateOf(original, { ...original, title: 'Rewritten title for this ticket' })).toBe(false);
    expect(isLaterStateOf(original, { ...original, impact: { ...original.impact, patientCareImpact: !original.impact.patientCareImpact } })).toBe(false);
    expect(isLaterStateOf(original, { ...original, createdAt: '2026-01-01T00:00:00.000Z' })).toBe(false);
  });

  it('rejects rewritten, removed or reordered history', () => {
    const original = find('INC-1001');
    const events = original.activityTimeline;
    expect(isLaterStateOf(original, { ...original, activityTimeline: events.slice(0, -1) })).toBe(false);
    expect(isLaterStateOf(original, { ...original, activityTimeline: [events[1], events[0], ...events.slice(2)] })).toBe(false);
    expect(isLaterStateOf(original, { ...original, activityTimeline: events.map((e, i) => (i === 1 ? { ...e, actor: 'Someone Else' } : e)) })).toBe(false);
    expect(isLaterStateOf(original, { ...original, troubleshootingNotes: original.troubleshootingNotes.slice(1) })).toBe(false);
  });

  it('rejects removed or edited escalations', () => {
    const original = find('INC-1008');
    expect(original.escalations.length).toBeGreaterThan(0);
    expect(isLaterStateOf(original, { ...original, escalations: [] })).toBe(false);
    expect(isLaterStateOf(original, { ...original, escalations: original.escalations.map((x) => ({ ...x, reason: 'Edited reason text' })) })).toBe(false);
  });

  it('never allows a documented resolution or closure to be rewritten', () => {
    const resolved = find('INC-1012');
    expect(isLaterStateOf(resolved, { ...resolved, rootCause: 'A different cause entirely.' })).toBe(false);
    const closed = ok(closeTicket(resolved, { closureNote: 'Reviewed with the department lead.', basedOn: latestEventId(resolved) }, ctx));
    expect(isLaterStateOf(resolved, closed)).toBe(true);
    expect(isLaterStateOf(closed, { ...closed, closureNote: 'Edited closure note.' })).toBe(false);
  });
});
