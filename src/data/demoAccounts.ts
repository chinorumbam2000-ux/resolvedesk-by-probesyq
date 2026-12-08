import type { UserRole } from '../auth/permissions';

/**
 * Synthetic demo sign-in accounts. Every person here is fictional; the
 * addresses use the reserved `.example` domain and cannot receive mail.
 *
 * No passwords are written here or anywhere in source control: the seed
 * hashes the password supplied in the DEMO_USER_PASSWORD environment variable
 * (set in your git-ignored .env) for each account, each with its own salt.
 * The static recruiter demo (src/demo) uses the same accounts as its role
 * personas, with no sign-in at all.
 */

export interface DemoAccount {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  jobTitle: string;
  /** Support-team profile (analysts.id) the account signs in as. */
  analystId?: string;
  /** Seeded tickets this requester submitted, linked to the account. */
  requesterOf?: { ticketId: string; requester: string }[];
}

export const DEMO_EMAIL_DOMAIN = 'resolvedesk.example';

const analyst = (id: string, analystId: string, displayName: string, jobTitle: string, login: string): DemoAccount => ({
  id,
  email: `${login}@${DEMO_EMAIL_DOMAIN}`,
  displayName,
  role: 'analyst',
  jobTitle,
  analystId,
});

/** One account per member of the synthetic support team, plus an administrator and two requesters. */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  analyst('USR-101', 'AN-101', 'Maya Okafor', 'LIS Analyst', 'maya.okafor'),
  analyst('USR-102', 'AN-102', 'Daniel Reyes', 'EHR Analyst', 'daniel.reyes'),
  analyst('USR-103', 'AN-103', 'Priya Raman', 'Interface Analyst', 'priya.raman'),
  analyst('USR-104', 'AN-104', 'Thomas Whitfield', 'Clinical Applications Analyst', 'thomas.whitfield'),
  analyst('USR-105', 'AN-105', 'Grace Lindqvist', 'Senior Application Analyst', 'grace.lindqvist'),
  analyst('USR-106', 'AN-106', 'Marcus Bell', 'EHR Analyst', 'marcus.bell'),
  {
    id: 'USR-201',
    email: `admin@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Riley Quinn',
    role: 'admin',
    jobTitle: 'Support Administrator',
  },
  {
    id: 'USR-301',
    email: `jordan.lee@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Jordan Lee',
    role: 'requester',
    jobTitle: 'Laboratory Technologist',
  },
  {
    id: 'USR-302',
    email: `jasmine.patel@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Jasmine Patel',
    role: 'requester',
    jobTitle: 'Laboratory Client Services Representative',
    requesterOf: [{ ticketId: 'INC-1021', requester: 'Jasmine Patel' }],
  },
];
