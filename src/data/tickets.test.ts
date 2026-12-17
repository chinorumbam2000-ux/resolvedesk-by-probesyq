import { describe, expect, it } from 'vitest';
import {
  ACTIVE_STATUSES,
  APPLICATIONS,
  APPLICATION_MODULES,
  DEPARTMENTS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type Ticket,
  type TicketStatus,
} from '../types/ticket';
import { analysts } from './analysts';
import { buildTicket, type TicketSeed } from './buildTicket';
import { seedTickets } from './tickets';

/**
 * Data-quality rules for the synthetic dataset. These protect the realism of
 * the portfolio: a resolved ticket must document its fix, an open ticket must
 * not claim a root cause, timelines must read in order, and so on.
 */

const ms = (iso: string) => Date.parse(iso);
const activeStatuses: readonly TicketStatus[] = ACTIVE_STATUSES;
const isActive = (t: Ticket) => activeStatuses.includes(t.status);
const eachTicket = it.each(seedTickets.map((t) => [t.id, t] as const));

describe('synthetic ticket dataset', () => {
  it('contains 20–25 tickets with sequential INC ids', () => {
    expect(seedTickets.length).toBeGreaterThanOrEqual(20);
    expect(seedTickets.length).toBeLessThanOrEqual(25);
    seedTickets.forEach((t, i) => expect(t.id).toBe(`INC-${1001 + i}`));
  });

  it('covers every status and priority, with Critical a minority', () => {
    for (const status of TICKET_STATUSES) expect(seedTickets.some((t) => t.status === status)).toBe(true);
    for (const priority of TICKET_PRIORITIES) expect(seedTickets.some((t) => t.priority === priority)).toBe(true);
    expect(seedTickets.filter((t) => t.priority === 'Critical').length).toBeLessThan(seedTickets.length / 4);
  });

  eachTicket('%s uses only controlled vocabulary and known analysts', (_, t) => {
    expect(TICKET_CATEGORIES).toContain(t.category);
    expect(APPLICATIONS).toContain(t.application);
    expect(DEPARTMENTS).toContain(t.department);
    if (t.assignedAnalystId) expect(analysts.map((a) => a.id)).toContain(t.assignedAnalystId);
  });

  eachTicket('%s has a chronological timeline that starts at creation and ends at the last update', (_, t) => {
    const times = t.activityTimeline.map((e) => ms(e.timestamp));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(t.activityTimeline[0].type).toBe('created');
    expect(times[0]).toBe(ms(t.createdAt));
    expect(times.at(-1)).toBe(ms(t.updatedAt));
    expect(new Set(t.activityTimeline.map((e) => e.id)).size).toBe(t.activityTimeline.length);
  });

  eachTicket('%s timeline ends in the ticket’s current status', (_, t) => {
    const lastTransition = t.activityTimeline.filter((e) => e.change && TICKET_STATUSES.includes(e.change.to as TicketStatus)).at(-1);
    expect(lastTransition?.change?.to ?? 'New').toBe(t.status);
  });

  eachTicket('%s records every troubleshooting note and escalation in the timeline', (_, t) => {
    expect(t.activityTimeline.filter((e) => e.type === 'note_added')).toHaveLength(t.troubleshootingNotes.length);
    expect(t.activityTimeline.filter((e) => e.type === 'escalated')).toHaveLength(t.escalations.length);
  });

  eachTicket('%s is unassigned only while New', (_, t) => {
    expect(t.assignedAnalystId === null).toBe(t.status === 'New');
  });

  eachTicket('%s keeps resolution fields consistent with its status', (_, t) => {
    if (isActive(t)) {
      expect([t.rootCause, t.resolutionSummary, t.validationPerformed, t.resolvedAt, t.resolvedBy]).toEqual([
        null,
        null,
        null,
        null,
        null,
      ]);
      expect(t.activityTimeline.some((e) => e.type === 'validation_completed' || e.type === 'resolved')).toBe(false);
    } else {
      for (const field of [t.rootCause, t.resolutionSummary, t.validationPerformed]) {
        expect(field?.length ?? 0).toBeGreaterThan(40); // meaningful, not placeholder text
      }
      expect(t.resolvedAt && t.resolvedBy).toBeTruthy();
      const validation = t.activityTimeline.find((e) => e.type === 'validation_completed');
      expect(validation).toBeDefined();
      expect(ms(validation!.timestamp)).toBeLessThanOrEqual(ms(t.resolvedAt!));
    }
  });

  eachTicket('%s shows closure information only when Closed', (_, t) => {
    if (t.status === 'Closed') {
      expect(t.closedAt && t.closedBy).toBeTruthy();
      expect(ms(t.closedAt!)).toBeGreaterThan(ms(t.resolvedAt!));
    } else {
      expect([t.closedAt, t.closedBy]).toEqual([null, null]);
    }
  });

  eachTicket('%s has an escalation record whenever it is Escalated', (_, t) => {
    if (t.status === 'Escalated') expect(t.escalations.length).toBeGreaterThan(0);
  });

  eachTicket('%s is not resolved directly from Escalated (it returns to the analyst first)', (_, t) => {
    const resolved = t.activityTimeline.find((e) => e.type === 'resolved');
    if (resolved) expect(resolved.change?.from).toBe('In Progress');
  });

  eachTicket('%s has no note that duplicates a system milestone', (_, t) => {
    for (const note of t.troubleshootingNotes) expect(note.title).not.toMatch(/^validation completed$/i);
  });

  eachTicket('%s uses a module listed for its application (the Create Ticket catalog)', (_, t) => {
    expect(APPLICATION_MODULES[t.application]).toContain(t.module);
  });

  eachTicket('%s records its creation with status New', (_, t) => {
    expect(t.activityTimeline[0]).toMatchObject({ type: 'created', actor: t.requester, change: { from: null, to: 'New' } });
  });

  eachTicket('%s matches impact to priority', (_, t) => {
    if (t.priority === 'Critical') {
      expect(t.impact.patientCareImpact).toBe(true);
      expect(['Multiple Departments', 'Organization-wide']).toContain(t.impact.scope);
    }
    if (t.priority === 'Low') expect(t.impact.scope).not.toBe('Organization-wide');
  });
});

/**
 * Laboratory coverage. ResolveDesk supports EHR, LIS and clinical systems, so
 * laboratory incidents are the larger share without crowding out the rest.
 * These checks look at structure (modules, statuses, who did the work), not
 * at exact wording.
 */
const LAB_APPLICATIONS: readonly string[] = ['LIS', 'Laboratory Results'];
const isLaboratory = (t: Ticket) =>
  LAB_APPLICATIONS.includes(t.application) || t.department === 'Laboratory' || /laborator|\blab\b|result/i.test(`${t.module} ${t.title}`);
const notesOf = (t: Ticket) => t.troubleshootingNotes.map((n) => `${n.title} ${n.detail}`).join(' ');

describe('laboratory incident coverage', () => {
  it('keeps laboratory incidents to roughly half to two thirds of the dataset', () => {
    const share = seedTickets.filter(isLaboratory).length / seedTickets.length;
    expect(share).toBeGreaterThanOrEqual(0.5);
    expect(share).toBeLessThanOrEqual(0.65);
  });

  it('keeps non-laboratory breadth across pharmacy, radiology, HIM, access, documentation and registration', () => {
    const other = seedTickets.filter((t) => !isLaboratory(t));
    for (const application of ['Pharmacy', 'Radiology', 'Clinical Documentation', 'Patient Registration', 'EHR'])
      expect(other.some((t) => t.application === application)).toBe(true);
    expect(other.some((t) => t.department === 'Health Information Management')).toBe(true);
    expect(other.some((t) => t.category === 'Access / Security')).toBe(true);
  });

  it.each([
    'Instrument Interfaces',
    'Auto-Verification Rules',
    'Test Build / Reference Ranges',
    'Critical Result Notification',
    'Microbiology Result Reporting',
    'Result Display / Cumulative View',
    'Laboratory Order Catalog',
    'Laboratory Turnaround Time Report',
    'Outbound Results Interface (ORU^R01)',
  ])('has an investigated incident in %s', (module) => {
    expect(seedTickets.some((t) => t.module === module && t.troubleshootingNotes.length > 0)).toBe(true);
  });

  it('traces an analyzer incident through the middleware and protects downtime results', () => {
    const t = seedTickets.find((x) => x.module === 'Instrument Interfaces')!;
    expect(notesOf(t)).toMatch(/middleware/i);
    expect(notesOf(t)).toMatch(/manual/i);
    expect(t.validationPerformed).toBeTruthy();
  });

  it('documents a corrected result that did not reach the EHR, with its validation', () => {
    const t = seedTickets.find((x) => /corrected/i.test(x.rootCause ?? ''));
    expect(t?.validationPerformed).toBeTruthy();
  });

  it('ties a unit change to its terminology consequence', () => {
    expect(seedTickets.some((t) => /UCUM/.test(notesOf(t)) && /LOINC/.test(notesOf(t)))).toBe(true);
  });

  it('spreads laboratory work across several analysts', () => {
    const owners = new Set(seedTickets.filter(isLaboratory).map((t) => t.assignedAnalystId).filter(Boolean));
    expect(owners.size).toBeGreaterThanOrEqual(4);
  });
});

describe('seed builder escalation rules', () => {
  const base: TicketSeed = {
    id: 'INC-1900',
    title: 'Synthetic escalation fixture',
    description: 'Synthetic ticket used to check seed escalation rules.',
    requester: 'Test Requester',
    requesterRole: 'Nurse',
    department: 'Nursing',
    application: 'LIS',
    module: 'Result Entry',
    category: 'Interface / HL7',
    priority: 'High',
    impact: seedTickets[0].impact,
    createdAt: '2026-12-01 08:00',
  };
  const working: TicketSeed['steps'] = [
    { at: '2026-12-01 08:05', kind: 'assign', analystId: 'AN-101' },
    { at: '2026-12-01 08:10', kind: 'status', to: 'In Progress', by: 'AN-101' },
  ];

  it('only enters Escalated through an escalate step, which records the escalation', () => {
    expect(() => buildTicket({ ...base, steps: [...working!, { at: '2026-12-01 08:20', kind: 'status', to: 'Escalated', by: 'AN-101' }] })).toThrow(
      /use an escalate step/,
    );
  });

  it('only leaves Escalated for In Progress, recorded as a return from that escalation', () => {
    const escalate = { at: '2026-12-01 08:20', kind: 'escalate', by: 'AN-101', destination: 'Interface Team', reason: 'mapping change required', notes: 'Synthetic escalation notes for the fixture.' } as const;
    expect(() => buildTicket({ ...base, steps: [...working!, escalate, { at: '2026-12-01 09:00', kind: 'status', to: 'Pending', by: 'AN-101' }] })).toThrow(
      /Escalated → Pending is not allowed/,
    );
    const ticket = buildTicket({ ...base, steps: [...working!, escalate, { at: '2026-12-01 09:00', kind: 'status', to: 'In Progress', by: 'AN-101', reason: 'mapping deployed' }] });
    expect(ticket.activityTimeline.at(-1)).toMatchObject({
      type: 'status_changed',
      change: { from: 'Escalated', to: 'In Progress' },
      message: 'Status changed from Escalated to In Progress after the Interface Team escalation — mapping deployed',
    });
  });
});
