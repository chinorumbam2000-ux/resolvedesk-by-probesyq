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
