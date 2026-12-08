import { FACILITY_TIME_ZONE } from '../config/app';

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: FACILITY_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: FACILITY_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: FACILITY_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dayHeadingFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: FACILITY_TIME_ZONE,
  weekday: 'long',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

// en-CA formats dates as YYYY-MM-DD, which makes a sortable calendar-day key.
const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: FACILITY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "Wednesday, Nov 18, 2026" (facility time). */
export function formatDayHeading(iso: string): string {
  return dayHeadingFormatter.format(new Date(iso));
}

/** Facility calendar day, "2026-11-18", for grouping events by day. */
export function facilityDayKey(iso: string): string {
  return dayKeyFormatter.format(new Date(iso));
}

/** "Dec 5, 2026 · 06:52" (24-hour, facility time). */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)}`;
}

/** "Dec 5, 2026" */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** "06:52" */
export function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
}

/** Full timestamp for tooltips and screen readers. */
export function formatDateTimeLong(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

/** Compact elapsed-time label: "45m", "6h 48m", "1d 4h". */
export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.round(ms / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}
