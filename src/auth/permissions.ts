/**
 * ResolveDesk roles and permissions: the single, authoritative model.
 *
 * The server enforces it on every protected API operation (server/app.ts,
 * server/ticketCommands.ts); the browser uses the same table only to decide
 * what to show. Hiding a button is never the protection: the API refuses
 * any operation the signed-in user's role does not grant.
 */

export const USER_ROLES = ['requester', 'analyst', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  requester: 'Requester',
  analyst: 'Application Analyst',
  admin: 'Support Administrator',
};

export const PERMISSIONS = [
  /** Submit a ticket as yourself. */
  'ticket:create',
  /** Submit a ticket on behalf of a named requester (support staff taking a call). */
  'ticket:create_on_behalf',
  /** See the tickets you submitted, and their progress. */
  'ticket:view_own',
  /** See every ticket, the full queue, the dashboard and the analyst directory. */
  'ticket:view_all',
  'ticket:assign',
  'ticket:change_status',
  'ticket:change_priority',
  'ticket:add_note',
  'ticket:escalate',
  'ticket:resume',
  'ticket:resolve',
  'ticket:close',
  /** See the list of user accounts (read-only). */
  'user:view',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const ANALYST_PERMISSIONS = [
  'ticket:create',
  'ticket:create_on_behalf',
  'ticket:view_all',
  'ticket:assign',
  'ticket:change_status',
  'ticket:change_priority',
  'ticket:add_note',
  'ticket:escalate',
  'ticket:resume',
  'ticket:resolve',
  'ticket:close',
] as const satisfies readonly Permission[];

/**
 * What each role may do. An administrator has every analyst permission plus
 * read-only visibility of user accounts. No role can bypass the workflow
 * rules: an administrator resolves or closes a ticket under exactly the same
 * rules as an analyst, and nobody can delete or edit the audit history.
 */
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  requester: ['ticket:create', 'ticket:view_own'],
  analyst: ANALYST_PERMISSIONS,
  admin: [...ANALYST_PERMISSIONS, 'user:view'],
};

/** The signed-in user, as the API reports it. Never includes credentials. */
export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  /** Job title shown with the name, e.g. "Senior Application Analyst" or "Laboratory Technologist". */
  jobTitle: string;
  /** The linked support-team profile (analysts.id), for analysts. */
  analystId: string | null;
}

export const isUserRole = (value: unknown): value is UserRole => USER_ROLES.includes(value as UserRole);

/** True if the user's role grants the permission. No user: no permissions. */
export function can(user: Pick<AuthUser, 'role'> | null | undefined, permission: Permission): boolean {
  if (!user || !isUserRole(user.role)) return false;
  return ROLE_PERMISSIONS[user.role].includes(permission);
}

/** Where a user lands after signing in: requesters see their own tickets, support staff the dashboard. */
export const homePathFor = (user: Pick<AuthUser, 'role'>): string => (can(user, 'ticket:view_all') ? '/' : '/my-tickets');

/** Messages for authentication and authorization failures (shared by API and browser). */
export const AUTH_MESSAGES = {
  unauthenticated: 'Sign in to continue.',
  forbidden: 'You do not have permission to perform this action.',
  invalidCredentials: 'The email or password is incorrect.',
  tooManyAttempts: 'Too many sign-in attempts. Wait a few minutes, then try again.',
  sessionExpired: 'Your session has ended. Sign in again to continue.',
} as const;
