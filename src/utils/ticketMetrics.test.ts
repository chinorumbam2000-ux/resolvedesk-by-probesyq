import { describe, expect, it } from 'vitest';
import { seedTickets } from '../data/tickets';
import { formatDuration } from './format';
import { calculateDashboardMetrics, getLatestActivity, getRecentTickets } from './ticketMetrics';

describe('dashboard metrics', () => {
  it('are calculated from the synthetic dataset', () => {
    const m = calculateDashboardMetrics(seedTickets);
    expect(m).toMatchObject({
      active: 14,
      new: 2,
      inProgress: 4,
      pending: 3,
      escalated: 2,
      unassigned: 2,
      urgent: 7,
      critical: 1,
      resolved: 10,
      awaitingClosure: 5,
      resolutionSampleSize: 10,
    });
    expect(formatDuration(m.averageResolutionMs!)).toBe('5h 38m');
  });

  it('handle an empty result set', () => {
    expect(calculateDashboardMetrics([])).toMatchObject({ active: 0, averageResolutionMs: null });
  });

  it('list the newest tickets first and report the latest activity', () => {
    expect(getRecentTickets(seedTickets, 3).map((t) => t.id)).toEqual(['INC-1019', 'INC-1023', 'INC-1013']);
    expect(getLatestActivity(seedTickets)).toBe('2026-12-05T08:05:00-05:00');
  });
});

describe('formatDuration', () => {
  it.each([
    [45 * 60_000, '45m'],
    [2 * 3_600_000, '2h'],
    [6 * 3_600_000 + 46 * 60_000, '6h 46m'],
    [25 * 3_600_000 + 10 * 60_000, '1d 1h'],
    [48 * 3_600_000, '2d'],
  ])('%i ms → %s', (ms, label) => expect(formatDuration(ms)).toBe(label));
});
