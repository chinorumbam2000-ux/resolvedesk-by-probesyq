import { can, type AuthUser, type Permission, type UserRole } from '../auth/permissions';
import { analysts as seedAnalysts } from '../data/analysts';
import { DEMO_ACCOUNTS, type DemoAccount } from '../data/demoAccounts';
import { seedTickets } from '../data/tickets';
import type { UserSummary } from '../services/apiContract';
import {
  AuthenticationRequiredError,
  PermissionDeniedError,
  TicketActionError,
  TicketValidationError,
} from '../services/ticketErrors';
import type { SignInResult, TicketService } from '../services/ticketService';
import type { Analyst, Ticket } from '../types/ticket';
import { toRequesterTicket, type RequesterTicket } from '../utils/requesterView';
import { ADMIN_ACTOR_ROLE, applyTicketAction, InvalidChangeError, isValidRecord, type TicketAction } from '../utils/ticketAction';
import { accountRequesterFields, createNewTicket, nextTicketId, validateTicketDraft } from '../utils/ticketIntake';
import {
  addInvestigationNote,
  assignTicket,
  changeTicketPriority,
  changeTicketStatus,
  closeTicket,
  escalateTicket,
  resolveTicket,
  resumeInvestigation,
  type Actor,
} from '../utils/ticketWorkflow';

/**
 * The static recruiter demo's ticket service: the same interface as the HTTP
 * service in src/services/ticketService.ts, backed by an in-memory copy of
 * the synthetic seed dataset instead of the ResolveDesk API.
 *
 * It follows the same rules as the server (server/ticketCommands.ts):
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
  return { analysts: structuredClone(seedAnalysts), tickets, owners };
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

  /** Who the audit history records: the support-team profile, or the administrator account. */
  const actorFor = (user: AuthUser): Actor => {
    const profile = user.analystId ? state.analysts.find((a) => a.id === user.analystId) : undefined;
    if (profile) return profile;
    if (user.role === 'admin') return { id: user.id, name: user.displayName, role: ADMIN_ACTOR_ROLE };
    throw new PermissionDeniedError();
  };

  const find = (id: string) => state.tickets.find((t) => t.id === id) ?? null;
  // Callers get copies: nothing outside this service can change the store.
  const copy = structuredClone;

  const perform =
    (permission: Permission, action: TicketAction) =>
    async (ticketId: string, input: unknown): Promise<Ticket> => {
      const user = requireUser(permission);
      const ticket = find(ticketId);
      if (!ticket) throw new TicketActionError({ form: `Ticket ${ticketId} was not found.` }, 'not_found');
      const changed = applyTicketAction(ticket, input, action, { actor: actorFor(user), analysts: state.analysts, now: now() });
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
      const onBehalf = can(user, 'ticket:create_on_behalf');
      const fields = draft && typeof draft === 'object' && !Array.isArray(draft) ? (draft as Record<string, unknown>) : {};
      // A requester cannot submit as someone else: name and role come from the account.
      const submitted = onBehalf ? fields : { ...fields, ...accountRequesterFields(user.displayName, user.jobTitle) };
      const validated = validateTicketDraft(submitted);
      if (!validated.ok) throw new TicketValidationError(validated.errors);

      const ticket = createNewTicket(validated.input, nextTicketId(state.tickets.map((t) => t.id)), now());
      if (!isValidRecord(ticket, state.analysts)) throw new InvalidChangeError(ticket.id);
      state.tickets = [...state.tickets, ticket];
      if (!onBehalf) state.owners.set(ticket.id, user.id);
      return copy(ticket);
    },

    assignTicket: perform('ticket:assign', assignTicket),
    updateTicketStatus: perform('ticket:change_status', changeTicketStatus),
    updateTicketPriority: perform('ticket:change_priority', changeTicketPriority),
    addInvestigationNote: perform('ticket:add_note', addInvestigationNote),
    escalateTicket: perform('ticket:escalate', escalateTicket),
    resumeInvestigation: perform('ticket:resume', resumeInvestigation),
    resolveTicket: perform('ticket:resolve', resolveTicket),
    closeTicket: perform('ticket:close', closeTicket),
  } satisfies TicketService & Record<string, unknown>;

  return service;
}

export type DemoTicketService = ReturnType<typeof createDemoTicketService>;

let instance: DemoTicketService | null = null;

/** The recruiter demo's one store for this page (created on first use). */
export const demoTicketService = (): DemoTicketService => (instance ??= createDemoTicketService());
