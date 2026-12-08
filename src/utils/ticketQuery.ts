import {
  ACTIVE_STATUSES,
  APPLICATIONS,
  DEPARTMENTS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type Analyst,
  type Application,
  type Department,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../types/ticket';

/**
 * Ticket queue query: search, filters, and sort, plus their URL representation.
 *
 * Everything here is pure so it can be unit-tested and later mirrored by a
 * server-side query (the same parameters can be sent to an API unchanged).
 */

// ---------------------------------------------------------------------------
// Query shape
// ---------------------------------------------------------------------------

/** Status filter: one status, or every unresolved status at once. */
export type StatusFilter = TicketStatus | 'active';
/** Analyst filter: an analyst id, or tickets with no owner. */
export type AnalystFilter = string | 'unassigned';

export const SORT_KEYS = ['created', 'priority', 'status', 'id', 'title', 'analyst'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export interface TicketQuery {
  search: string;
  status: StatusFilter | null;
  priority: TicketPriority | null;
  category: TicketCategory | null;
  application: Application | null;
  department: Department | null;
  analyst: AnalystFilter | null;
  sort: SortKey;
  dir: SortDirection;
}

export type TicketFilterKey = 'status' | 'priority' | 'category' | 'application' | 'department' | 'analyst';
export const FILTER_KEYS: TicketFilterKey[] = ['status', 'priority', 'category', 'application', 'department', 'analyst'];

export interface SortOption {
  key: SortKey;
  label: string;
  /** The direction applied when this sort is first chosen. */
  defaultDir: SortDirection;
  ascLabel: string;
  descLabel: string;
}

export const SORT_OPTIONS: SortOption[] = [
  { key: 'created', label: 'Created', defaultDir: 'desc', ascLabel: 'Oldest first', descLabel: 'Newest first' },
  { key: 'priority', label: 'Priority', defaultDir: 'desc', ascLabel: 'Lowest first', descLabel: 'Highest first' },
  { key: 'status', label: 'Status', defaultDir: 'asc', ascLabel: 'Workflow order', descLabel: 'Reverse workflow order' },
  { key: 'id', label: 'Ticket ID', defaultDir: 'asc', ascLabel: 'Ascending', descLabel: 'Descending' },
  { key: 'title', label: 'Title', defaultDir: 'asc', ascLabel: 'A–Z', descLabel: 'Z–A' },
  { key: 'analyst', label: 'Assigned analyst', defaultDir: 'asc', ascLabel: 'A–Z', descLabel: 'Z–A' },
];

export const DEFAULT_SORT: { sort: SortKey; dir: SortDirection } = { sort: 'created', dir: 'desc' };

export const EMPTY_QUERY: TicketQuery = {
  search: '',
  status: null,
  priority: null,
  category: null,
  application: null,
  department: null,
  analyst: null,
  ...DEFAULT_SORT,
};

export const MAX_SEARCH_LENGTH = 100;

export function sortOption(key: SortKey): SortOption {
  return SORT_OPTIONS.find((option) => option.key === key) ?? SORT_OPTIONS[0];
}

export function countActiveFilters(query: TicketQuery): number {
  return FILTER_KEYS.filter((key) => query[key] !== null).length + (query.search.trim() ? 1 : 0);
}

// ---------------------------------------------------------------------------
// URL parameters
// ---------------------------------------------------------------------------

/** "In Progress" → "in-progress", "Interface / HL7" → "interface-hl7". */
export function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Matches a URL value against an allowed list by slug, so "In%20Progress" and "in-progress" both work. */
function fromSlug<T extends string>(raw: string | null, allowed: readonly T[]): T | null {
  if (!raw) return null;
  const slug = toSlug(raw);
  return allowed.find((value) => toSlug(value) === slug) ?? null;
}

function parseStatus(raw: string | null): StatusFilter | null {
  if (raw && toSlug(raw) === 'active') return 'active';
  return fromSlug(raw, TICKET_STATUSES);
}

function parseAnalyst(raw: string | null, analysts: Analyst[]): AnalystFilter | null {
  if (!raw) return null;
  if (toSlug(raw) === 'unassigned') return 'unassigned';
  return analysts.find((a) => a.id.toLowerCase() === raw.trim().toLowerCase())?.id ?? null;
}

/**
 * Reads the query from URL parameters. Unknown parameters and invalid values
 * are ignored, so a hand-edited or stale link always renders a valid queue.
 */
export function parseTicketQuery(params: URLSearchParams, analysts: Analyst[]): TicketQuery {
  const sort = fromSlug(params.get('sort'), SORT_KEYS) ?? DEFAULT_SORT.sort;
  const rawDir = params.get('dir')?.toLowerCase();
  const dir: SortDirection = rawDir === 'asc' || rawDir === 'desc' ? rawDir : sortOption(sort).defaultDir;

  return {
    search: (params.get('search') ?? '').slice(0, MAX_SEARCH_LENGTH),
    status: parseStatus(params.get('status')),
    priority: fromSlug(params.get('priority'), TICKET_PRIORITIES),
    category: fromSlug(params.get('category'), TICKET_CATEGORIES),
    application: fromSlug(params.get('application'), APPLICATIONS),
    department: fromSlug(params.get('department'), DEPARTMENTS),
    analyst: parseAnalyst(params.get('analyst'), analysts),
    sort,
    dir,
  };
}

/** Writes the query as readable URL parameters, omitting defaults. */
export function serializeTicketQuery(query: TicketQuery): URLSearchParams {
  const params = new URLSearchParams();
  const search = query.search.trim();
  if (search) params.set('search', search);
  for (const key of FILTER_KEYS) {
    const value = query[key];
    if (value === null) continue;
    params.set(key, key === 'analyst' ? value.toLowerCase() : toSlug(value));
  }
  if (query.sort !== DEFAULT_SORT.sort || query.dir !== DEFAULT_SORT.dir) {
    params.set('sort', query.sort);
    if (query.dir !== sortOption(query.sort).defaultDir) params.set('dir', query.dir);
  }
  return params;
}

// ---------------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------------

const activeStatuses: readonly TicketStatus[] = ACTIVE_STATUSES;

function searchableText(ticket: Ticket, analystsById: Map<string, Analyst>): string {
  const analyst = ticket.assignedAnalystId ? analystsById.get(ticket.assignedAnalystId) : undefined;
  return [
    ticket.id,
    ticket.title,
    ticket.description,
    ticket.department,
    ticket.application,
    ticket.module ?? '',
    ticket.category,
    ticket.requester,
    analyst?.name ?? 'unassigned',
  ]
    .join('\n')
    .toLowerCase();
}

/**
 * Applies search and filters. Search is case-insensitive and every word must
 * match somewhere in the ticket, so "lab printer" narrows rather than widens.
 */
export function filterTickets(tickets: Ticket[], query: TicketQuery, analystsById: Map<string, Analyst>): Ticket[] {
  const terms = query.search.toLowerCase().split(/\s+/).filter(Boolean);

  return tickets.filter((ticket) => {
    if (query.status === 'active' ? !activeStatuses.includes(ticket.status) : query.status && ticket.status !== query.status)
      return false;
    if (query.priority && ticket.priority !== query.priority) return false;
    if (query.category && ticket.category !== query.category) return false;
    if (query.application && ticket.application !== query.application) return false;
    if (query.department && ticket.department !== query.department) return false;
    if (query.analyst === 'unassigned' ? ticket.assignedAnalystId !== null : query.analyst && ticket.assignedAnalystId !== query.analyst)
      return false;
    if (terms.length > 0) {
      const text = searchableText(ticket, analystsById);
      if (!terms.every((term) => text.includes(term))) return false;
    }
    return true;
  });
}

// ---------------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------------

const priorityRank = (p: TicketPriority) => TICKET_PRIORITIES.length - TICKET_PRIORITIES.indexOf(p); // Critical highest
const statusRank = (s: TicketStatus) => TICKET_STATUSES.indexOf(s); // workflow order
const byNewest = (a: Ticket, b: Ticket) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

export function sortTickets(
  tickets: Ticket[],
  sort: SortKey,
  dir: SortDirection,
  analystsById: Map<string, Analyst>,
): Ticket[] {
  const sign = dir === 'asc' ? 1 : -1;
  const analystName = (t: Ticket) => (t.assignedAnalystId ? analystsById.get(t.assignedAnalystId)?.name : undefined);

  const compare = (a: Ticket, b: Ticket): number => {
    switch (sort) {
      case 'created':
        return sign * (Date.parse(a.createdAt) - Date.parse(b.createdAt));
      case 'priority':
        return sign * (priorityRank(a.priority) - priorityRank(b.priority));
      case 'status':
        return sign * (statusRank(a.status) - statusRank(b.status));
      case 'id':
        return sign * a.id.localeCompare(b.id, 'en', { numeric: true });
      case 'title':
        return sign * a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
      case 'analyst': {
        const [nameA, nameB] = [analystName(a), analystName(b)];
        if (!nameA || !nameB) return nameA ? -1 : nameB ? 1 : 0; // unassigned always last
        return sign * nameA.localeCompare(nameB, 'en');
      }
    }
  };

  // Ties fall back to newest first, so the order is always deterministic.
  return [...tickets].sort((a, b) => compare(a, b) || byNewest(a, b) || a.id.localeCompare(b.id));
}

export function applyTicketQuery(tickets: Ticket[], query: TicketQuery, analystsById: Map<string, Analyst>): Ticket[] {
  return sortTickets(filterTickets(tickets, query, analystsById), query.sort, query.dir, analystsById);
}
