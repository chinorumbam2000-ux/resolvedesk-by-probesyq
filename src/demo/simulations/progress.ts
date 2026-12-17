import type { Ticket, TicketStatus } from '../../types/ticket';
import type { TicketActionName } from '../../utils/ticketAction';
import { IMPACT_STATE_LABELS, type EvidenceItem, type ImpactStage, type ImpactState, type SimulationDefinition } from './definitions';

/**
 * Progress through a guided simulation, derived from the ticket itself.
 *
 * The ticket is the record of what the analyst has done (notes, escalations,
 * status). The simulation keeps only what the ticket cannot: how much
 * evidence has been revealed, and whether the owning team's correction and the
 * department's recovery have been reported. Everything else (which step is
 * next, the department's state, whether an action is allowed yet) is computed
 * here, so the two can never disagree.
 */

export interface SimulationState {
  /** When the replay began (ISO). Status changes after this form the case's progression. */
  startedAt: string;
  /** Notes and escalations on the ticket when the replay began; only later ones count. */
  baselineNotes: number;
  baselineEscalations: number;
  /** The replay began with the ticket Open, so the analyst first starts the investigation. */
  startedOpen: boolean;
  /** Evidence items revealed so far, in order. */
  revealed: number;
  /** The owning team's correction (or an escalated team's response) has been reported. */
  corrected: boolean;
  /** The department has confirmed its workflow has recovered. */
  recovered: boolean;
}

export type SimulationTaskId =
  | 'start'
  | 'evidence'
  | 'findings'
  | 'escalate'
  | 'correction'
  | 'resume'
  | 'record_correction'
  | 'resolve'
  | 'recovery'
  | 'close';

export interface SimulationTask {
  id: SimulationTaskId;
  label: string;
  /** What to do, and which ResolveDesk action does it. */
  guidance: string;
  done: boolean;
}

export type SimulationStatus = 'not_started' | 'in_progress' | 'completed';

export const SIMULATION_STATUS_LABELS: Record<SimulationStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

export function initialSimulationState(ticket: Ticket, startedAt: string): SimulationState {
  return {
    startedAt,
    baselineNotes: ticket.troubleshootingNotes.length,
    baselineEscalations: ticket.escalations.length,
    startedOpen: ticket.status === 'Open' || ticket.status === 'New',
    revealed: 0,
    corrected: false,
    recovered: false,
  };
}

const isDone = (status: TicketStatus) => status === 'Resolved' || status === 'Closed';

/** The simulation's steps in order, each marked done or not from the ticket and the simulation state. */
export function simulationTasks(def: SimulationDefinition, ticket: Ticket, state: SimulationState): SimulationTask[] {
  const notesAdded = ticket.troubleshootingNotes.length - state.baselineNotes;
  const newEscalations = ticket.escalations.slice(state.baselineEscalations);
  const resolved = isDone(ticket.status);
  const tasks: SimulationTask[] = [];

  if (state.startedOpen) {
    tasks.push({
      id: 'start',
      label: 'Start the investigation',
      guidance: 'Use Change status to move the ticket to In Progress, with a short reason.',
      done: !['New', 'Open'].includes(ticket.status) || resolved,
    });
  }
  tasks.push(
    {
      id: 'evidence',
      label: 'Follow the evidence',
      guidance: 'Choose the next check under Available evidence. Each finding explains what it rules in or out.',
      done: state.revealed >= def.evidence.length,
    },
    {
      id: 'findings',
      label: 'Record your findings',
      guidance: `Use Add note. A good note covers: ${def.findingsHint}`,
      done: notesAdded >= 1,
    },
  );

  if (def.escalation) {
    const { destination } = def.escalation;
    const escalated = newEscalations.some((e) => e.destination === destination);
    tasks.push(
      {
        id: 'escalate',
        label: `Escalate to ${destination}`,
        guidance: `Use Escalate ticket, choose ${destination}, and hand off the evidence below.`,
        done: escalated,
      },
      {
        id: 'correction',
        label: def.correction.action,
        guidance: `${destination} is working on it. Record their response when it arrives.`,
        done: state.corrected,
      },
      {
        id: 'resume',
        label: 'Resume the investigation',
        guidance: `Use Resume investigation, noting what ${destination} changed.`,
        done: escalated && ticket.status !== 'Escalated',
      },
    );
  } else {
    tasks.push({
      id: 'correction',
      label: def.correction.action,
      guidance: `The fix is made in ${def.correction.source}, outside ResolveDesk. Confirm it here once the owning team reports it done.`,
      done: state.corrected,
    });
  }

  tasks.push(
    {
      id: 'record_correction',
      label: 'Record the corrective action',
      guidance: `Use Add note. A good note covers: ${def.correctionHint}`,
      done: notesAdded >= 2,
    },
    {
      id: 'resolve',
      label: 'Validate and resolve',
      guidance: `Use Resolve ticket. Root cause, corrective action and validation are all required. Good validation shows: ${def.validationHint}`,
      done: resolved,
    },
    {
      id: 'recovery',
      label: 'Confirm operational recovery',
      guidance: `Validation shows the systems work again. Now check that ${def.department}'s workflow has recovered.`,
      done: state.recovered,
    },
    {
      id: 'close',
      label: 'Close the ticket',
      guidance: 'Use Close ticket with a short closure note.',
      done: ticket.status === 'Closed',
    },
  );
  return tasks;
}

/** The first step not yet done, or null when the simulation is complete. */
export const currentTask = (tasks: readonly SimulationTask[]): SimulationTask | null => tasks.find((t) => !t.done) ?? null;

/** Every step before `id` is done (the step itself is open to the analyst). */
function reached(tasks: readonly SimulationTask[], id: SimulationTaskId): boolean {
  const index = tasks.findIndex((t) => t.id === id);
  return index !== -1 && tasks.slice(0, index).every((t) => t.done);
}

/** The department's state: it changes as the incident is worked, and is restored only once the department confirms it. */
export function impactState(tasks: readonly SimulationTask[], state: SimulationState): ImpactState {
  if (state.recovered) return 'restored';
  if (state.corrected) return 'recovering';
  const findings = tasks.find((t) => t.id === 'findings');
  if (findings?.done && reached(tasks, 'findings')) return 'stabilized';
  return 'active';
}

/** What the "next check" button reveals now, or null if the next step is an analyst action instead. */
export function nextReveal(def: SimulationDefinition, tasks: readonly SimulationTask[], state: SimulationState): EvidenceItem | null {
  const next = currentTask(tasks);
  if (!next) return null;
  if (next.id === 'evidence') return def.evidence[state.revealed] ?? null;
  if (next.id === 'correction') return def.correction;
  if (next.id === 'recovery') return def.recovery;
  return null;
}

/** The state after revealing the next item. Throws with guidance if nothing can be revealed yet. */
export function reveal(def: SimulationDefinition, ticket: Ticket, state: SimulationState): SimulationState {
  const tasks = simulationTasks(def, ticket, state);
  const next = currentTask(tasks);
  if (!next) throw new SimulationStepError('This simulation is complete.');
  if (next.id === 'evidence') return { ...state, revealed: state.revealed + 1 };
  if (next.id === 'correction') return { ...state, corrected: true };
  if (next.id === 'recovery') return { ...state, recovered: true };
  throw new SimulationStepError(`Next step: ${next.label}. ${next.guidance}`);
}

/** A step taken out of order in a guided simulation. */
export class SimulationStepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SimulationStepError';
  }
}

/**
 * Whether a ticket action fits the simulation's current step. The shared
 * workflow rules still apply on top; this only stops a step being skipped
 * (resolving before the cause is found, closing before the department has
 * recovered) or the wrong team being asked for help. Returns the reason, or
 * null if the action may go ahead.
 */
export function simulationGuard(
  def: SimulationDefinition,
  ticket: Ticket,
  state: SimulationState,
  action: TicketActionName,
  input: unknown,
): string | null {
  const tasks = simulationTasks(def, ticket, state);
  const next = currentTask(tasks);
  if (!next) return null;
  const pending = `Guided simulation: first, ${next.label.toLowerCase()}. ${next.guidance}`;

  switch (action) {
    case 'escalateTicket': {
      if (!def.escalation) return `Guided simulation: this incident does not need another team. ${def.noEscalation ?? ''}`.trim();
      if (tasks.find((t) => t.id === 'escalate')?.done) return `Guided simulation: this incident has already been escalated to ${def.escalation.destination}.`;
      if (!reached(tasks, 'escalate')) return pending;
      const destination = (input as { destination?: unknown } | null)?.destination;
      if (destination !== def.escalation.destination) {
        return `Guided simulation: the evidence points to ${def.escalation.destination}. ${def.escalation.why}`;
      }
      return null;
    }
    case 'resumeInvestigation':
      if (def.escalation && !state.corrected) return `Guided simulation: ${def.escalation.destination} has not responded yet. Record their response first.`;
      return null;
    case 'resolveTicket':
      return reached(tasks, 'resolve') ? null : pending;
    case 'closeTicket':
      return reached(tasks, 'close') ? null : pending;
    default:
      return null;
  }
}

export function simulationStatus(ticket: Ticket | null, state: SimulationState | undefined): SimulationStatus {
  if (!state || !ticket) return 'not_started';
  return ticket.status === 'Closed' && state.recovered ? 'completed' : 'in_progress';
}

export interface SimulationView {
  definition: SimulationDefinition;
  status: SimulationStatus;
  tasks: SimulationTask[];
  current: SimulationTask | null;
  /** Diagnostic evidence revealed so far. */
  evidence: EvidenceItem[];
  /** The label of the item the "next check" button reveals, if any. */
  nextReveal: string | null;
  correction: EvidenceItem | null;
  recovery: EvidenceItem | null;
  impact: { state: ImpactState; label: string; stage: ImpactStage; workaroundActive: boolean };
  /** Status changes since the replay began, in order. */
  progression: { at: string; to: string }[];
}

/** Everything the simulation panel shows, for a started simulation. */
export function simulationView(def: SimulationDefinition, ticket: Ticket, state: SimulationState): SimulationView {
  const tasks = simulationTasks(def, ticket, state);
  const stateNow = impactState(tasks, state);
  const started = Date.parse(state.startedAt);
  return {
    definition: def,
    status: simulationStatus(ticket, state),
    tasks,
    current: currentTask(tasks),
    evidence: def.evidence.slice(0, state.revealed),
    nextReveal: nextReveal(def, tasks, state)?.action ?? null,
    correction: state.corrected ? def.correction : null,
    recovery: state.recovered ? def.recovery : null,
    impact: { state: stateNow, label: IMPACT_STATE_LABELS[stateNow], stage: def.impact.stages[stateNow], workaroundActive: stateNow !== 'restored' },
    progression: ticket.activityTimeline
      .filter((e) => Date.parse(e.timestamp) >= started && e.change && e.type !== 'priority_changed' && e.type !== 'assigned')
      .map((e) => ({ at: e.timestamp, to: e.change!.to })),
  };
}
