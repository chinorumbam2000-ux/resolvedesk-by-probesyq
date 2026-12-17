import { can, type AuthUser, type Permission, type UserRole } from '../auth/permissions';
import { analysts as seedAnalysts } from '../data/analysts';
import { DEMO_ACCOUNTS, type DemoAccount } from '../data/demoAccounts';
import { buildTicket } from '../data/buildTicket';
import { seedTickets, ticketSeeds } from '../data/tickets';
import type { UserSummary } from '../services/apiContract';
import { AuthenticationRequiredError, PermissionDeniedError, TicketActionError } from '../services/ticketErrors';
import type { SignInResult, TicketService } from '../services/ticketService';
import type { Analyst, Ticket } from '../types/ticket';
import { toRequesterTicket, type RequesterTicket } from '../utils/requesterView';
import {
  applyTicketAction,
  InvalidChangeError,
  isValidRecord,
  mapTicketActions,
  prepareTicketSubmission,
  resolveActor,
  type TicketAction,
  type TicketActionName,
} from '../utils/ticketAction';
import { createNewTicket, nextTicketId } from '../utils/ticketIntake';
import { assignTicket, latestEventId } from '../utils/ticketWorkflow';
import { SIMULATIONS, simulationFor, type SimulationDefinition } from './simulations/definitions';
import {
  initialSimulationState,
  reveal,
  simulationGuard,
  simulationStatus,
  simulationView,
  type SimulationState,
  type SimulationStatus,
  type SimulationView,
} from './simulations/progress';

/**
 * The static recruiter demo's ticket service: the same interface as the HTTP
 * service in src/services/ticketService.ts, backed by an in-memory copy of
 * the synthetic seed dataset instead of the ResolveDesk API.
 *
 * It shares the server's domain behaviour (src/utils/ticketAction.ts); only
 * the store differs. Like server/ticketCommands.ts:
 * - every operation checks the persona's role with the shared permission
 *   table (src/auth/permissions.ts);
 * - every analyst action goes through applyTicketAction and the shared
 *   workflow rules, including the `basedOn` stale-form check;
 * - a new ticket is validated with the shared intake rules, and a requester
 *   always submits as themself;
 * - requesters see their own tickets only, through the requester view.
 *
 * Changes live only in this page's memory: refreshing the page (or Reset
 * Demo) starts again from the seed data. Nothing is sent anywhere. The chosen
 * role is kept in sessionStorage, so a refresh or a deep link keeps it.
 */

/** The role personas offered on the role selector: synthetic accounts from the seed data. */
export const DEMO_PERSONAS: Record<UserRole, string> = {
  analyst: 'USR-105', // Tadiwa Chimukoko, Senior Application Analyst
  requester: 'USR-302', // Susan Garande, submitted INC-1021
  admin: 'USR-201', // Nyasha Sibanda, Support Administrator
};

/** The part of the Web Storage API the demo uses (sessionStorage in the browser). */
export type RoleStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface DemoTicketServiceOptions {
  /** Where the chosen role is remembered. Defaults to sessionStorage, or memory if there is none. */
  storage?: RoleStorage;
  now?: () => Date;
}

const ROLE_KEY = 'resolvedesk.demo.role';

function memoryStorage(): RoleStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

function defaultStorage(): RoleStorage {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {
    // Storage disabled by the browser.
  }
  return memoryStorage();
}

const toAuthUser = (account: DemoAccount): AuthUser => ({
  id: account.id,
  email: account.email,
  displayName: account.displayName,
  role: account.role,
  jobTitle: account.jobTitle,
  analystId: account.analystId ?? null,
});

const ticketNumber = (id: string) => Number(id.replace(/^INC-/, ''));
const byNumber = (a: Ticket, b: Ticket) => ticketNumber(a.id) - ticketNumber(b.id);

interface DemoState {
  analysts: Analyst[];
  tickets: Ticket[];
  /** Ticket id → the requester account that submitted it (as the database's requester_user_id). */
  owners: Map<string, string>;
  /** Ticket id → progress of a started guided simulation (src/demo/simulations). */
  simulations: Map<string, SimulationState>;
}

/** A replayed guided incident's latest event lands this long before the analyst starts it. */
const REPLAY_LEAD_MS = 10 * 60_000;

/** The ticket with every timestamp moved by the same amount, so its latest event falls at `latestAt`. */
function shiftTimes(ticket: Ticket, latestAt: number): Ticket {
  const delta = latestAt - Date.parse(ticket.updatedAt);
  const move = (iso: string) => new Date(Date.parse(iso) + delta).toISOString();
  const moveOrNull = (iso: string | null) => (iso === null ? null : move(iso));
  return {
    ...ticket,
    createdAt: move(ticket.createdAt),
    updatedAt: move(ticket.updatedAt),
    resolvedAt: moveOrNull(ticket.resolvedAt),
    closedAt: moveOrNull(ticket.closedAt),
    troubleshootingNotes: ticket.troubleshootingNotes.map((n) => ({ ...n, createdAt: move(n.createdAt) })),
    escalations: ticket.escalations.map((x) => ({ ...x, escalatedAt: move(x.escalatedAt) })),
    activityTimeline: ticket.activityTimeline.map((e) => ({ ...e, timestamp: move(e.timestamp) })),
  };
}

export interface SimulationSummary {
  definition: SimulationDefinition;
  status: SimulationStatus;
}

/** A fresh copy of the synthetic seed data, linked to the demo accounts as the database seed links them. */
function initialState(): DemoState {
  const tickets = structuredClone(seedTickets).sort(byNumber);
  const owners = new Map<string, string>();
  for (const account of DEMO_ACCOUNTS) {
    for (const link of account.requesterOf ?? []) {
      if (tickets.some((t) => t.id === link.ticketId && t.requester === link.requester)) owners.set(link.ticketId, account.id);
    }
  }
  return { analysts: structuredClone(seedAnalysts), tickets, owners, simulations: new Map() };
}

/** When the synthetic accounts were created: before the first seeded ticket. */
const ACCOUNTS_CREATED_AT = new Date(Math.min(...seedTickets.map((t) => Date.parse(t.createdAt)))).toISOString();

export function createDemoTicketService({ storage = defaultStorage(), now = () => new Date() }: DemoTicketServiceOptions = {}) {
  let state = initialState();
  const accounts = DEMO_ACCOUNTS.map(toAuthUser);

  // The chosen role: remembered in storage (best effort) so a refresh keeps it.
  let role: string | null = null;
  try {
    role = storage.getItem(ROLE_KEY);
  } catch {
    // Storage unavailable: no role remembered.
  }
  const rememberRole = (value: UserRole | null) => {
    role = value;
    try {
      if (value) storage.setItem(ROLE_KEY, value);
      else storage.removeItem(ROLE_KEY);
    } catch {
      // Storage unavailable: the role lasts until the page is reloaded.
    }
  };

  /** The persona for the chosen role, or null if no role has been chosen. */
  const currentUser = (): AuthUser | null => {
    const id = role && Object.hasOwn(DEMO_PERSONAS, role) ? DEMO_PERSONAS[role as UserRole] : null;
    return accounts.find((a) => a.id === id) ?? null;
  };

  /** As the API: 401 without a session, 403 if the role does not grant the permission. */
  const requireUser = (permission: Permission): AuthUser => {
    const user = currentUser();
    if (!user) throw new AuthenticationRequiredError();
    if (!can(user, permission)) throw new PermissionDeniedError();
    return user;
  };

  const find = (id: string) => state.tickets.find((t) => t.id === id) ?? null;
  // Callers get copies: nothing outside this service can change the store.
  const copy = structuredClone;

  /** The started simulation for a ticket, if any. */
  const activeSimulation = (ticketId: string) => {
    const definition = simulationFor(ticketId);
    const progress = state.simulations.get(ticketId);
    return definition && progress ? { definition, progress } : null;
  };

  const perform =
    (permission: Permission, action: TicketAction, name: TicketActionName) =>
    async (ticketId: string, input: unknown): Promise<Ticket> => {
      const user = requireUser(permission);
      const ticket = find(ticketId);
      if (!ticket) throw new TicketActionError({ form: `Ticket ${ticketId} was not found.` }, 'not_found');
      // A guided simulation only stops a step being skipped; the workflow rules below still decide the rest.
      const simulation = activeSimulation(ticketId);
      const refused = simulation && simulationGuard(simulation.definition, ticket, simulation.progress, name, input);
      if (refused) throw new TicketActionError({ form: refused });
      const changed = applyTicketAction(ticket, input, action, { actor: resolveActor(user, state.analysts), analysts: state.analysts, now: now() });
      state.tickets = state.tickets.map((t) => (t.id === ticketId ? changed : t));
      return copy(changed);
    };

  const service = {
    // -----------------------------------------------------------------------
    // Session: a chosen role instead of a sign-in
    // -----------------------------------------------------------------------

    async getSession(): Promise<AuthUser | null> {
      return copy(currentUser());
    },

    /** The demo has no passwords; a role is chosen with chooseRole. */
    async signIn(): Promise<SignInResult> {
      return { ok: false, message: 'This demo needs no sign-in. Choose a role to explore ResolveDesk.' };
    },

    /** Forgets the chosen role (Switch role). Demo-session changes are kept until the page is refreshed. */
    async signOut(): Promise<void> {
      rememberRole(null);
    },

    /** Starts exploring as the persona for the role. */
    async chooseRole(role: UserRole): Promise<AuthUser> {
      rememberRole(role);
      const user = currentUser();
      if (!user) throw new AuthenticationRequiredError();
      return copy(user);
    },

    /** Discards every demo-session change: back to the seed data. The chosen role is kept. */
    reset(): void {
      state = initialState();
    },

    // -----------------------------------------------------------------------
    // Requester: own tickets only
    // -----------------------------------------------------------------------

    async listMyTickets(): Promise<RequesterTicket[]> {
      const user = requireUser('ticket:view_own');
      return state.tickets.filter((t) => state.owners.get(t.id) === user.id).map((t) => toRequesterTicket(copy(t), state.analysts));
    },

    async getMyTicket(id: string): Promise<RequesterTicket | null> {
      const user = requireUser('ticket:view_own');
      const ticket = find(id);
      if (!ticket) return null;
      if (state.owners.get(id) !== user.id) throw new PermissionDeniedError();
      return toRequesterTicket(copy(ticket), state.analysts);
    },

    // -----------------------------------------------------------------------
    // Support team
    // -----------------------------------------------------------------------

    async listUsers(): Promise<UserSummary[]> {
      requireUser('user:view');
      return accounts
        .map((a) => ({ ...a, active: true, createdAt: ACCOUNTS_CREATED_AT }))
        .sort((a, b) => a.role.localeCompare(b.role) || a.displayName.localeCompare(b.displayName));
    },

    async listTickets(): Promise<Ticket[]> {
      requireUser('ticket:view_all');
      return copy(state.tickets);
    },

    async getTicketById(id: string): Promise<Ticket | null> {
      requireUser('ticket:view_all');
      return copy(find(id));
    },

    async listAnalysts(): Promise<Analyst[]> {
      requireUser('ticket:view_all');
      return copy(state.analysts);
    },

    async createTicket(draft: unknown): Promise<Ticket> {
      const user = requireUser('ticket:create');
      const { input, onBehalf } = prepareTicketSubmission(user, draft);

      const ticket = createNewTicket(input, nextTicketId(state.tickets.map((t) => t.id)), now());
      if (!isValidRecord(ticket, state.analysts)) throw new InvalidChangeError(ticket.id);
      state.tickets = [...state.tickets, ticket];
      if (!onBehalf) state.owners.set(ticket.id, user.id);
      return copy(ticket);
    },

    // -----------------------------------------------------------------------
    // Guided support simulations (demo only; in memory, cleared by Reset Demo)
    // -----------------------------------------------------------------------

    /** Every simulation with its status in this session. */
    listSimulations(): SimulationSummary[] {
      requireUser('ticket:view_all');
      return SIMULATIONS.map((definition) => ({
        definition,
        status: simulationStatus(find(definition.ticketId), state.simulations.get(definition.ticketId)),
      }));
    },

    /** The simulation offered on a ticket: its definition, and its progress once started. */
    getSimulation(ticketId: string): { definition: SimulationDefinition; view: SimulationView | null } | null {
      requireUser('ticket:view_all');
      const definition = simulationFor(ticketId);
      const ticket = find(ticketId);
      if (!definition || !ticket) return null;
      const progress = state.simulations.get(ticketId);
      return { definition, view: progress ? simulationView(definition, copy(ticket), progress) : null };
    },

    /**
     * Starts (or restarts) a simulation: the ticket is replayed from the
     * point the simulation begins, rebuilt from its own seed steps.
     */
    startSimulation(ticketId: string): void {
      const definition = simulationFor(ticketId);
      const seed = ticketSeeds.find((s) => s.id === ticketId);
      const user = requireUser('ticket:add_note');
      if (!definition || !seed) throw new TicketActionError({ form: `No guided simulation for ${ticketId}.` }, 'not_found');
      const startedAt = now();
      // The incident is replayed as if it was reported shortly before now, keeping the seed's intervals.
      let replay = shiftTimes(
        buildTicket({ ...seed, steps: (seed.steps ?? []).slice(0, definition.startAfterSteps) }),
        startedAt.getTime() - REPLAY_LEAD_MS,
      );
      // The analyst who starts it takes the ticket, through the same assignment rule and audit event as Reassign.
      const actor = resolveActor(user, state.analysts);
      if (user.analystId && replay.assignedAnalystId !== user.analystId) {
        replay = applyTicketAction(
          replay,
          { analystId: user.analystId, reason: 'Picked up as a guided incident.', basedOn: latestEventId(replay) },
          assignTicket,
          { actor, analysts: state.analysts, now: startedAt },
        );
      }
      state.tickets = state.tickets.map((t) => (t.id === ticketId ? replay : t));
      state.simulations.set(ticketId, initialSimulationState(replay, startedAt.toISOString()));
    },

    /** Reveals the next piece of evidence, the owning team's correction, or the department's recovery. */
    advanceSimulation(ticketId: string): void {
      requireUser('ticket:add_note');
      const simulation = activeSimulation(ticketId);
      const ticket = find(ticketId);
      if (!simulation || !ticket) throw new TicketActionError({ form: 'Start the simulation first.' });
      state.simulations.set(ticketId, reveal(simulation.definition, ticket, simulation.progress));
    },

    ...mapTicketActions(perform),
  } satisfies TicketService & Record<string, unknown>;

  return service;
}

export type DemoTicketService = ReturnType<typeof createDemoTicketService>;

let instance: DemoTicketService | null = null;

/** The recruiter demo's one store for this page (created on first use). */
export const demoTicketService = (): DemoTicketService => (instance ??= createDemoTicketService());
