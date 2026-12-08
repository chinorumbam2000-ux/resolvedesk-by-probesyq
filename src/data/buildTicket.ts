import { analysts } from './analysts';
import type {
  ActivityEvent,
  Application,
  Department,
  EscalationDestination,
  EscalationRecord,
  Ticket,
  TicketCategory,
  TicketImpact,
  TicketPriority,
  TicketStatus,
  TroubleshootingNote,
} from '../types/ticket';
import {
  assignmentEvent,
  closedEvent,
  createTicketCreatedEvent,
  escalatedEvent,
  escalationReturnEvent,
  noteAddedEvent,
  priorityChangeEvent,
  resolutionDocumentedEvent,
  resolvedEvent,
  statusChangeEvent,
  validationCompletedEvent,
} from '../utils/ticketEvents';
import { transitionWorkflow, type TransitionWorkflow } from '../utils/ticketWorkflow';

/**
 * Builds synthetic tickets by replaying a sequence of workflow steps.
 *
 * Status, assignment, priority, timestamps and the activity timeline are all
 * derived from the steps, so the seed data cannot contradict itself (for
 * example a Closed ticket without a resolution, or a timeline that disagrees
 * with the ticket's status). Invalid sequences throw while the module loads.
 */

/** Seed timestamps are written as facility-local "YYYY-MM-DD HH:mm" (EST, UTC-05:00). */
type SeedTime = `${number}-${number}-${number} ${number}:${number}`;

export type TicketStep =
  | { at: SeedTime; kind: 'assign'; analystId: string; by?: string }
  | { at: SeedTime; kind: 'status'; to: TicketStatus; by: string; reason?: string }
  | { at: SeedTime; kind: 'priority'; to: TicketPriority; by: string; reason: string }
  | { at: SeedTime; kind: 'note'; by: string; title: string; detail: string }
  | {
      at: SeedTime;
      kind: 'escalate';
      by: string;
      destination: EscalationDestination;
      reason: string;
      notes: string;
      externalReference?: string;
    }
  | {
      at: SeedTime;
      kind: 'resolve';
      by: string;
      validatedAt: SeedTime;
      rootCause: string;
      resolutionSummary: string;
      validationPerformed: string;
    }
  | { at: SeedTime; kind: 'close'; by: string; comment: string };

export interface TicketSeed {
  id: string;
  title: string;
  description: string;
  requester: string;
  requesterRole: string;
  department: Department;
  application: Application;
  module: string;
  category: TicketCategory;
  /** Priority assigned at intake; later changes come from `priority` steps. */
  priority: TicketPriority;
  impact: TicketImpact;
  createdAt: SeedTime;
  steps?: TicketStep[];
}

const FACILITY_UTC_OFFSET = '-05:00';

export function seedTime(value: SeedTime): string {
  return `${value.replace(' ', 'T')}:00${FACILITY_UTC_OFFSET}`;
}

/** Resolves an analyst id or passes a display name through unchanged. */
function displayName(idOrName: string): string {
  return analysts.find((a) => a.id === idOrName)?.name ?? idOrName;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function buildTicket(seed: TicketSeed): Ticket {
  const fail = (message: string): never => {
    throw new Error(`[seed ${seed.id}] ${message}`);
  };

  const timeline: ActivityEvent[] = [];
  const notes: TroubleshootingNote[] = [];
  const escalations: EscalationRecord[] = [];

  const pushShared = (event: Omit<ActivityEvent, 'id'>) =>
    timeline.push({ id: `${seed.id}-E${pad(timeline.length + 1)}`, ...event });

  let status: TicketStatus = 'New';
  let priority: TicketPriority = seed.priority;
  let assignedAnalystId: string | null = null;
  let rootCause: string | null = null;
  let resolutionSummary: string | null = null;
  let validationPerformed: string | null = null;
  let resolvedAt: string | null = null;
  let resolvedBy: string | null = null;
  let closedAt: string | null = null;
  let closedBy: string | null = null;
  let closureNote: string | null = null;

  /** Applies a transition only if the shared lifecycle allows it through one of the given workflows. */
  const setStatus = (
    at: string,
    to: TicketStatus,
    actor: string,
    reason: string | undefined,
    workflows: readonly TransitionWorkflow[],
  ) => {
    const workflow = transitionWorkflow(status, to);
    if (!workflow || !workflows.includes(workflow)) {
      fail(`${status} → ${to} is not allowed here (${workflow ? `requires the ${workflow} workflow` : 'not in the lifecycle'})`);
    }
    pushShared(statusChangeEvent(at, actor, status, to, reason));
    status = to;
  };

  const createdAt = seedTime(seed.createdAt);
  timeline.push(createTicketCreatedEvent(seed.id, createdAt, seed.requester, seed.requesterRole));

  let previous = createdAt;
  for (const step of seed.steps ?? []) {
    const at = seedTime(step.at);
    if (Date.parse(at) < Date.parse(previous)) fail(`step at ${step.at} is out of chronological order`);
    if (status === 'Closed') fail('no activity is allowed after closure');
    previous = at;

    switch (step.kind) {
      case 'assign': {
        const analyst = analysts.find((a) => a.id === step.analystId) ?? fail(`unknown analyst ${step.analystId}`);
        const actor = displayName(step.by ?? step.analystId);
        const from = assignedAnalystId ? displayName(assignedAnalystId) : null;
        pushShared(assignmentEvent(at, actor, from, analyst));
        assignedAnalystId = analyst.id;
        if (status === 'New') setStatus(at, 'Open', actor, undefined, ['status']);
        break;
      }
      case 'status': {
        if (!assignedAnalystId && step.to !== 'Open') fail(`cannot move to ${step.to} while unassigned`);
        if (step.to === 'Escalated') fail('use an escalate step so the escalation is recorded');
        const actor = displayName(step.by);
        if (status === 'Escalated') {
          // Return from the open escalation, through the escalation workflow.
          if (transitionWorkflow(status, step.to) !== 'escalation') fail(`Escalated → ${step.to} is not allowed`);
          pushShared(escalationReturnEvent(at, actor, escalations[escalations.length - 1].destination, step.reason));
          status = step.to;
        } else {
          setStatus(at, step.to, actor, step.reason, ['status']);
        }
        break;
      }
      case 'priority': {
        if (step.to === priority) fail(`priority is already ${step.to}`);
        const actor = displayName(step.by);
        pushShared(priorityChangeEvent(at, actor, priority, step.to, step.reason));
        priority = step.to;
        break;
      }
      case 'note': {
        const author = displayName(step.by);
        notes.push({
          id: `${seed.id}-N${pad(notes.length + 1)}`,
          createdAt: at,
          author,
          title: step.title,
          detail: step.detail,
        });
        pushShared(noteAddedEvent(at, author, step.title));
        break;
      }
      case 'escalate': {
        const actor = displayName(step.by);
        escalations.push({
          id: `${seed.id}-X${pad(escalations.length + 1)}`,
          destination: step.destination,
          reason: step.reason,
          notes: step.notes,
          escalatedAt: at,
          escalatedBy: actor,
          externalReference: step.externalReference ?? null,
        });
        pushShared(escalatedEvent(at, actor, step.destination, step.reason, step.externalReference));
        setStatus(at, 'Escalated', actor, undefined, ['escalation']);
        break;
      }
      case 'resolve': {
        if (transitionWorkflow(status, 'Resolved') !== 'resolution') fail(`a ${status} ticket cannot be resolved`);
        if (!assignedAnalystId) fail('cannot resolve an unassigned ticket');
        const validatedAt = seedTime(step.validatedAt);
        if (Date.parse(validatedAt) > Date.parse(at)) fail('validation must be completed before resolution');
        const actor = displayName(step.by);
        pushShared(validationCompletedEvent(validatedAt, actor));
        pushShared(resolutionDocumentedEvent(at, actor));
        pushShared(resolvedEvent(at, actor, displayName(assignedAnalystId!)));
        status = 'Resolved';
        rootCause = step.rootCause;
        resolutionSummary = step.resolutionSummary;
        validationPerformed = step.validationPerformed;
        resolvedAt = at;
        resolvedBy = actor;
        break;
      }
      case 'close': {
        if (transitionWorkflow(status, 'Closed') !== 'closure') fail('a ticket can only be closed after it is resolved');
        const actor = displayName(step.by);
        pushShared(closedEvent(at, actor, step.comment));
        status = 'Closed';
        closedAt = at;
        closedBy = actor;
        closureNote = step.comment;
        break;
      }
    }
  }

  // Validation events may be back-dated relative to the resolve step itself;
  // re-sort (stable) and number events in final chronological order.
  timeline.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  timeline.forEach((event, index) => {
    event.id = `${seed.id}-E${pad(index + 1)}`;
  });

  return {
    id: seed.id,
    title: seed.title,
    description: seed.description,
    requester: seed.requester,
    requesterRole: seed.requesterRole,
    department: seed.department,
    application: seed.application,
    module: seed.module,
    category: seed.category,
    priority,
    status,
    impact: seed.impact,
    assignedAnalystId,
    createdAt,
    updatedAt: timeline[timeline.length - 1].timestamp,
    troubleshootingNotes: notes,
    rootCause,
    escalations,
    resolutionSummary,
    validationPerformed,
    resolvedAt,
    resolvedBy,
    closedAt,
    closedBy,
    closureNote,
    activityTimeline: timeline,
  };
}
