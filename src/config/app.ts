export const APP_NAME = 'ResolveDesk';
export const APP_VENDOR = 'ProbeSyQ';
export const APP_SUBTITLE = 'EHR, LIS & Clinical Systems Support Portal';

/**
 * Time zone of the fictional facility. All timestamps are displayed in this
 * zone so a ticket reads the same for every viewer, as it would on a shared
 * support queue.
 */
export const FACILITY_TIME_ZONE = 'America/New_York';

export const DEMO_NOTICE = {
  title: 'Demonstration Environment',
  body: 'This environment uses synthetic data only. No real patient information or protected health information (PHI) is used.',
} as const;

/** The public source repository: the complete full-stack implementation. */
export const REPOSITORY_URL = 'https://github.com/chinorumbam2000-ux/resolvedesk-by-probesyq';

/**
 * The static recruiter demo build: its persistent label (the banner on every
 * page) and its one explanation (the entry page).
 */
export const RECRUITER_DEMO_NOTICE = {
  title: 'Recruiter Demo · Synthetic Data',
  body: 'This recruiter demo runs entirely in your browser with a fixed synthetic dataset. No account is needed, and no real patient information or protected health information (PHI) is used. Changes reset when the page is refreshed.',
} as const;
