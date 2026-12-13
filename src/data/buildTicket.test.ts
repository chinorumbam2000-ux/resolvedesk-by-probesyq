import { describe, expect, it } from 'vitest';
import { buildTicket, type TicketSeed } from './buildTicket';

const base: TicketSeed = {
  id: 'INC-9001',
  title: 'Test seed',
  description: 'Synthetic seed used to exercise the builder.',
  requester: 'Test Requester',
  requesterRole: 'Registered Nurse',
  department: 'Nursing',
  application: 'EHR',
  module: 'Flowsheets',
  category: 'EHR Application',
  priority: 'Medium',
  impact: { scope: 'Single User', patientCareImpact: false, description: 'None.', workaround: null },
  createdAt: '2026-12-01 09:00',
};

const resolve = {
  kind: 'resolve',
  by: 'AN-101',
  validatedAt: '2026-12-01 09:50',
  rootCause: 'Cause',
  resolutionSummary: 'Fix',
  validationPerformed: 'Checked',
} as const;

describe('buildTicket', () => {
  it('derives status, assignment, and timeline from the steps', () => {
    const ticket = buildTicket({
      ...base,
      steps: [
        { at: '2026-12-01 09:10', kind: 'assign', analystId: 'AN-101' },
        { at: '2026-12-01 09:12', kind: 'status', to: 'In Progress', by: 'AN-101' },
        { ...resolve, at: '2026-12-01 10:00' },
        { at: '2026-12-02 10:00', kind: 'close', by: 'AN-105', comment: 'Closure review completed.' },
      ],
    });
    expect(ticket.status).toBe('Closed');
    expect(ticket.assignedAnalystId).toBe('AN-101');
    expect(ticket.resolvedBy).toBe('Rutendo Moyo');
    expect(ticket.closedBy).toBe('Tadiwa Chimukoko');
    expect(ticket.activityTimeline.map((e) => e.type)).toEqual([
      'created',
      'assigned',
      'status_changed',
      'status_changed',
      'validation_completed',
      'resolution_added',
      'resolved',
      'closed',
    ]);
    expect(ticket.activityTimeline.map((e) => e.id)).toEqual(
      ticket.activityTimeline.map((_, i) => `INC-9001-E${String(i + 1).padStart(2, '0')}`),
    );
  });

  it.each([
    ['closing before resolution', [{ at: '2026-12-01 09:10', kind: 'assign', analystId: 'AN-101' }, { at: '2026-12-01 09:20', kind: 'close', by: 'AN-101' }]],
    ['resolving while unassigned', [{ ...resolve, at: '2026-12-01 10:00' }]],
    ['steps out of chronological order', [{ at: '2026-12-01 08:00', kind: 'assign', analystId: 'AN-101' }]],
    ['an unknown analyst', [{ at: '2026-12-01 09:10', kind: 'assign', analystId: 'AN-999' }]],
    ['setting Resolved without a resolve step', [{ at: '2026-12-01 09:10', kind: 'assign', analystId: 'AN-101' }, { at: '2026-12-01 09:20', kind: 'status', to: 'Resolved', by: 'AN-101' }]],
    ['validation after resolution', [{ at: '2026-12-01 09:10', kind: 'assign', analystId: 'AN-101' }, { ...resolve, at: '2026-12-01 09:40' }]],
  ] as [string, TicketSeed['steps']][])('rejects %s', (_, steps) => {
    expect(() => buildTicket({ ...base, steps })).toThrow(/INC-9001/);
  });
});
