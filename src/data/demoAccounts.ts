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
  analyst('USR-101', 'AN-101', 'Rutendo Moyo', 'LIS Analyst', 'rutendo.moyo'),
  analyst('USR-102', 'AN-102', 'Tendai Ncube', 'EHR Analyst', 'tendai.ncube'),
  analyst('USR-103', 'AN-103', 'Farai Chikowore', 'Interface Analyst', 'farai.chikowore'),
  analyst('USR-104', 'AN-104', 'Tinashe Mupfumi', 'Clinical Applications Analyst', 'tinashe.mupfumi'),
  analyst('USR-105', 'AN-105', 'Tadiwa Chimukoko', 'Senior Application Analyst', 'tadiwa.chimukoko'),
  analyst('USR-106', 'AN-106', 'Simbarashe Dube', 'EHR Analyst', 'simbarashe.dube'),
  {
    id: 'USR-201',
    email: `admin@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Nyasha Sibanda',
    role: 'admin',
    jobTitle: 'Support Administrator',
  },
  {
    id: 'USR-301',
    email: `tatenda.mhlanga@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Tatenda Mhlanga',
    role: 'requester',
    jobTitle: 'Laboratory Technologist',
  },
  {
    id: 'USR-302',
    email: `susan.garande@${DEMO_EMAIL_DOMAIN}`,
    displayName: 'Susan Garande',
    role: 'requester',
    jobTitle: 'Laboratory Client Services Representative',
    requesterOf: [{ ticketId: 'INC-1021', requester: 'Susan Garande' }],
  },
];
