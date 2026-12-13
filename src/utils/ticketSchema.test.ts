import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import type { Ticket } from '../types/ticket';
import { parseTicketRecord } from './ticketSchema';

const roundTrip = (ticket: unknown) => JSON.parse(JSON.stringify(ticket)) as Record<string, unknown>;
const newTicket = seedTickets.find((t) => t.status === 'New')!;

describe('parseTicketRecord', () => {
  it.each(seedTickets.map((t) => [t.id, t] as const))('accepts %s after a JSON round trip', (_, ticket) => {
    expect(parseTicketRecord(roundTrip(ticket), analysts)).toEqual(ticket);
  });

  it('drops unexpected properties instead of passing them through', () => {
    const parsed = parseTicketRecord({ ...roundTrip(newTicket), isAdmin: true, __proto__: { polluted: 1 } }, analysts);
    expect(parsed).not.toHaveProperty('isAdmin');
    expect(Object.keys(parsed!)).toEqual(Object.keys(newTicket));
  });

  const corrupt: [string, (t: Record<string, unknown>) => unknown][] = [
    ['not an object', () => 'INC-1025'],
    ['an array', () => []],
    ['a bad id', (t) => ({ ...t, id: 'INC-<img>' })],
    ['an empty title', (t) => ({ ...t, title: '   ' })],
    ['an unknown status', (t) => ({ ...t, status: 'Deleted' })],
    ['an unknown priority', (t) => ({ ...t, priority: 'Urgent' })],
    ['an unknown application', (t) => ({ ...t, application: 'Epic' })],
    ['a non-boolean patient care impact', (t) => ({ ...t, impact: { ...(t.impact as object), patientCareImpact: 'yes' } })],
    ['an invalid timestamp', (t) => ({ ...t, createdAt: 'yesterday' })],
    ['a timestamp without an offset', (t) => ({ ...t, updatedAt: '2026-12-05T10:00:00' })],
    ['a missing timeline', (t) => ({ ...t, activityTimeline: undefined })],
    ['an empty timeline', (t) => ({ ...t, activityTimeline: [] })],
    ['a malformed event', (t) => ({ ...t, activityTimeline: [{ type: 'created' }] })],
    ['an unknown analyst', (t) => ({ ...t, status: 'Open', assignedAnalystId: 'AN-999' })],
    ['an assignment with no assignment event', (t) => ({ ...t, assignedAnalystId: 'AN-101' })],
    ['closure details on an open ticket', (t) => ({ ...t, closedAt: t.createdAt, closedBy: 'Someone' })],
    ['notes that are not an array', (t) => ({ ...t, troubleshootingNotes: {} })],
    ['oversized text', (t) => ({ ...t, description: 'x'.repeat(5001) })],
  ];
  const escalated = roundTrip(seedTickets.find((t) => t.id === 'INC-1011'));
  const resolvedRec = roundTrip(seedTickets.find((t) => t.id === 'INC-1012'));
  const closedRec = roundTrip(seedTickets.find((t) => t.id === 'INC-1001'));
  const escalations = escalated.escalations as Record<string, unknown>[];
  // History-consistency rules, checked on a worked ticket (INC-1001: closed, with notes).
  const worked = roundTrip(seedTickets[0]);
  const events = worked.activityTimeline as Record<string, unknown>[];
  const historyCorruption: [string, () => unknown][] = [
    ['events out of order', () => ({ ...worked, activityTimeline: [events[0], events[4], events[2], events[3], events[1], ...events.slice(5)] })],
    ['a duplicated event id', () => ({ ...worked, activityTimeline: events.map((e, i) => (i === 2 ? { ...e, id: events[1].id } : e)) })],
    ['a status that disagrees with its history', () => ({ ...worked, status: 'In Progress', closedAt: null, closedBy: null, resolvedAt: null })],
    ['a priority that disagrees with its history', () => ({ ...roundTrip(seedTickets.find((t) => t.activityTimeline.some((e) => e.type === 'priority_changed'))), priority: 'Low' })],
    ['a note with no audit event', () => ({ ...worked, troubleshootingNotes: [...(worked.troubleshootingNotes as unknown[]), (worked.troubleshootingNotes as unknown[])[0]] })],
    ['a last update that is not the latest event', () => ({ ...worked, updatedAt: worked.createdAt })],
    ['an assignment that disagrees with its history', () => ({ ...worked, assignedAnalystId: 'AN-106' })],
    ['an active ticket with no owner', () => ({ ...roundTrip(seedTickets.find((t) => t.status === 'Open')), assignedAnalystId: null })],
    // Escalation history (INC-1011 is currently escalated to Vendor Support).
    ['an escalation with no audit event', () => ({ ...escalated, escalations: [...escalations, { ...escalations[0], id: 'INC-1011-X02' }] })],
    ['an escalation whose time disagrees with its event', () => ({ ...escalated, escalations: [{ ...escalations[0], escalatedAt: escalated.createdAt }] })],
    ['an escalation credited to someone else', () => ({ ...escalated, escalations: [{ ...escalations[0], escalatedBy: 'Someone Else' }] })],
    ['an unknown escalation destination', () => ({ ...escalated, escalations: [{ ...escalations[0], destination: 'Help Desk' }] })],
    ['a malformed escalation record', () => ({ ...escalated, escalations: [{ id: 'INC-1011-X01', destination: 'Vendor Support' }] })],
    ['escalations that are not an array', () => ({ ...escalated, escalations: { 0: escalations[0] } })],
    ['a non-string external reference', () => ({ ...escalated, escalations: [{ ...escalations[0], externalReference: 604417 }] })],
    // Resolution and closure (INC-1012 Resolved, INC-1001 Closed).
    ['a resolved ticket without validation', () => ({ ...resolvedRec, validationPerformed: null })],
    ['a resolved ticket without a root cause', () => ({ ...resolvedRec, rootCause: null })],
    ['a resolved ticket without a resolver', () => ({ ...resolvedRec, resolvedBy: null })],
    ['a resolved ticket with no validation event', () => ({ ...resolvedRec, activityTimeline: (resolvedRec.activityTimeline as Record<string, unknown>[]).filter((e) => e.type !== 'validation_completed') })],
    ['a resolution time not represented in history', () => ({ ...resolvedRec, resolvedAt: '2026-12-01T00:00:00.000Z' })],
    ['a resolver who is not the one in history', () => ({ ...resolvedRec, resolvedBy: 'Someone Else' })],
    ['activity recorded after resolution', () => {
      const tl = resolvedRec.activityTimeline as Record<string, unknown>[];
      const last = tl.at(-1)!;
      return { ...resolvedRec, troubleshootingNotes: [...(resolvedRec.troubleshootingNotes as unknown[]), { id: 'INC-1012-N99', createdAt: last.timestamp, author: 'Tadiwa Chimukoko', title: 'Late note', detail: 'Added after resolution.' }], activityTimeline: [...tl, { ...last, id: 'INC-1012-E99', type: 'note_added', message: 'Troubleshooting note added: Late note', change: null }] };
    }],
    ['a root cause on an unresolved ticket', () => ({ ...roundTrip(seedTickets.find((t) => t.id === 'INC-1013')), rootCause: 'Guessed early.' })],
    ['a closed ticket without prior resolution', () => ({ ...closedRec, rootCause: null, resolutionSummary: null, validationPerformed: null, resolvedAt: null, resolvedBy: null })],
    ['a closed ticket without a closure note', () => ({ ...closedRec, closureNote: null })],
    ['a closed ticket with no close event', () => {
      const tl = (closedRec.activityTimeline as Record<string, unknown>[]).map((e) => (e.type === 'closed' ? { ...e, type: 'status_changed' } : e));
      return { ...closedRec, activityTimeline: tl };
    }],
    ['a closure time that disagrees with its event', () => ({ ...closedRec, closedAt: closedRec.resolvedAt })],
    ['closure details on a resolved ticket', () => ({ ...resolvedRec, closedAt: resolvedRec.updatedAt, closedBy: 'Tadiwa Chimukoko', closureNote: 'Closed early.' })],
    ['an Escalated status with no escalation record', () => {
      const open = roundTrip(seedTickets.find((t) => t.id === 'INC-1006'));
      const timeline = open.activityTimeline as Record<string, unknown>[];
      const at = timeline.at(-1)!.timestamp;
      return { ...open, status: 'Escalated', activityTimeline: [...timeline, { id: 'INC-1006-E99', timestamp: at, type: 'status_changed', actor: 'Tadiwa Chimukoko', message: 'Status changed from Open to Escalated', change: { from: 'Open', to: 'Escalated' } }] };
    }],
  ];
  it.each(historyCorruption)('rejects a record with %s', (_, make) => {
    expect(parseTicketRecord(make(), analysts)).toBeNull();
  });
  it.each(corrupt)('rejects a record with %s', (_, mutate) => {
    expect(parseTicketRecord(mutate(roundTrip(newTicket)), analysts)).toBeNull();
  });

  it.each(['INC-1013', 'INC-1001'])('rejects a record (%s) without its closureNote field', (id) => {
    const { closureNote: _ignored, ...incomplete } = roundTrip(seedTickets.find((t) => t.id === id));
    void _ignored;
    expect(parseTicketRecord(incomplete, analysts)).toBeNull();
  });

  it('accepts a null module (requester not sure)', () => {
    const parsed = parseTicketRecord({ ...roundTrip(newTicket), module: null }, analysts);
    expect((parsed as Ticket).module).toBeNull();
  });
});
