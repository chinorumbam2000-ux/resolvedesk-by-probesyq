import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import { toRequesterTicket } from './requesterView';

const ticket = (id: string) => seedTickets.find((t) => t.id === id)!;

describe('toRequesterTicket', () => {
  it('keeps what the requester reported and where the ticket stands', () => {
    const source = ticket('INC-1021');
    const view = toRequesterTicket(source, analysts);
    expect(view).toMatchObject({
      id: 'INC-1021',
      title: source.title,
      description: source.description,
      requester: 'Susan Garande',
      status: source.status,
      priority: source.priority,
      impact: source.impact,
      assignedAnalyst: { name: 'Farai Chikowore', role: 'Interface Analyst' },
    });
  });

  it('leaves out internal support documentation', () => {
    for (const source of seedTickets) {
      const view = toRequesterTicket(source, analysts);
      const keys = Object.keys(view);
      for (const hidden of ['troubleshootingNotes', 'escalations', 'rootCause', 'validationPerformed', 'closureNote', 'activityTimeline', 'assignedAnalystId']) {
        expect(keys).not.toContain(hidden);
      }
      const text = JSON.stringify(view);
      for (const note of source.troubleshootingNotes) expect(text).not.toContain(note.detail);
      for (const escalation of source.escalations) expect(text).not.toContain(escalation.notes);
      if (source.rootCause) expect(text).not.toContain(source.rootCause);
    }
  });

  it('summarizes progress in plain language, without the reasons analysts recorded', () => {
    const resolved = seedTickets.find((t) => t.status === 'Closed' && t.escalations.length > 0)!;
    const messages = toRequesterTicket(resolved, analysts).updates.map((u) => u.message);
    expect(messages[0]).toBe('Ticket submitted');
    expect(messages).toContain('Resolved: the fix was applied and validated');
    expect(messages.at(-1)).toBe('Closed after review');
    const allowed = [
      /^Ticket submitted$/,
      /^(Assigned|Reassigned) to [\w .'-]+$/,
      /^(Status|Priority) changed from [\w ]+ to [\w ]+$/,
      /^Resolved: the fix was applied and validated$/,
      /^Closed after review$/,
    ];
    for (const message of messages) expect(allowed.some((pattern) => pattern.test(message))).toBe(true);
  });

  it('shows an unassigned ticket as awaiting assignment', () => {
    const fresh = seedTickets.find((t) => t.assignedAnalystId === null)!;
    expect(toRequesterTicket(fresh, analysts).assignedAnalyst).toBeNull();
  });
});
