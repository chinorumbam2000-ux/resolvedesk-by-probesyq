import { describe, expect, it } from 'vitest';
import { analysts } from '../data/analysts';
import { seedTickets } from '../data/tickets';
import { APPLICATIONS, DEPARTMENTS, TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, type Ticket } from '../types/ticket';
import {
  EMPTY_QUERY,
  applyTicketQuery,
  countActiveFilters,
  parseTicketQuery,
  serializeTicketQuery,
  toSlug,
  type TicketQuery,
} from './ticketQuery';

const byId = new Map(analysts.map((a) => [a.id, a]));
const run = (qs: string) => applyTicketQuery(seedTickets, parseTicketQuery(new URLSearchParams(qs), analysts), byId);
const ids = (tickets: Ticket[]) => tickets.map((t) => t.id);

describe('URL slugs', () => {
  const vocabularies: [string, readonly string[]][] = [
    ['statuses', TICKET_STATUSES],
    ['priorities', TICKET_PRIORITIES],
    ['categories', TICKET_CATEGORIES],
    ['applications', APPLICATIONS],
    ['departments', DEPARTMENTS],
  ];
  it.each(vocabularies)('are unique across %s', (_, values) => {
    expect(new Set(values.map(toSlug)).size).toBe(values.length);
  });
});

describe('filters', () => {
  it('default to all tickets, newest first', () => {
    const all = run('');
    expect(all).toHaveLength(24);
    expect([all[0].id, all.at(-1)!.id]).toEqual(['INC-1019', 'INC-1015']);
  });

  const singleValueCases = [
    ...TICKET_STATUSES.map((v) => ['status', v, 'status'] as const),
    ...TICKET_PRIORITIES.map((v) => ['priority', v, 'priority'] as const),
    ...TICKET_CATEGORIES.map((v) => ['category', v, 'category'] as const),
    ...APPLICATIONS.map((v) => ['application', v, 'application'] as const),
    ...DEPARTMENTS.map((v) => ['department', v, 'department'] as const),
  ];
  it.each(singleValueCases)('%s=%s matches exactly the tickets with that value', (param, value, field) => {
    const result = run(`${param}=${toSlug(value)}`);
    expect(result).toHaveLength(seedTickets.filter((t) => t[field] === value).length);
    expect(result.every((t) => t[field] === value)).toBe(true);
  });

  it.each(analysts.map((a) => [a.name, a.id] as const))('analyst filter: %s', (_, id) => {
    const result = run(`analyst=${id.toLowerCase()}`);
    expect(result).toHaveLength(seedTickets.filter((t) => t.assignedAnalystId === id).length);
    expect(result.every((t) => t.assignedAnalystId === id)).toBe(true);
  });

  it('supports Unassigned and All unresolved', () => {
    expect(run('analyst=unassigned').every((t) => t.assignedAnalystId === null)).toBe(true);
    expect(run('analyst=unassigned')).toHaveLength(3);
    expect(run('status=active')).toHaveLength(15);
  });

  it('accepts display values as well as slugs', () => {
    expect(run('status=In%20Progress')).toHaveLength(4);
    expect(run('status=IN-PROGRESS')).toHaveLength(4);
    expect(run('category=Interface%20/%20HL7')).toHaveLength(5);
  });

  it('combine with search (brief example: lab + High + In Progress + Laboratory)', () => {
    expect(ids(run('search=lab&priority=high&status=in-progress&department=laboratory'))).toEqual(['INC-1022']);
  });
});

describe('search', () => {
  it.each([
    ['ticket ID', 'inc-1007', (r: Ticket[]) => expect(ids(r)).toEqual(['INC-1007'])],
    ['title', 'TRACKING BOARD', (r: Ticket[]) => expect(ids(r)).toContain('INC-1013')],
    ['description', 'endocrinology', (r: Ticket[]) => expect(ids(r)).toEqual(['INC-1006'])],
    ['department', 'health information', (r: Ticket[]) => expect(r).toHaveLength(2)],
    ['module', 'EMPI', (r: Ticket[]) => expect(ids(r)).toEqual(['INC-1004'])],
    ['category', 'enhancement', (r: Ticket[]) => expect(ids(r).sort()).toEqual(['INC-1010', 'INC-1020'])],
    ['assigned analyst', 'priya', (r: Ticket[]) => expect(r.every((t) => t.assignedAnalystId === 'AN-103')).toBe(true)],
  ])('matches %s case-insensitively', (_, term, check) => check(run(`search=${encodeURIComponent(term)}`)));

  it('requires every word to match', () => {
    expect(run('search=label printer')).toHaveLength(1);
  });

  it('can return no results', () => {
    expect(run('search=zzz-no-match')).toEqual([]);
  });
});

describe('sorting', () => {
  it('priority: highest first by default, lowest first ascending', () => {
    expect(run('sort=priority')[0].priority).toBe('Critical');
    expect(run('sort=priority&dir=asc')[0].priority).toBe('Low');
  });

  it('status: workflow order', () => {
    const order = run('sort=status').map((t) => TICKET_STATUSES.indexOf(t.status));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('ticket ID, created date, and title', () => {
    expect(ids(run('sort=id'))).toEqual(ids(seedTickets));
    expect(run('sort=id&dir=desc')[0].id).toBe('INC-1024');
    expect(run('sort=created&dir=asc')[0].id).toBe('INC-1015');
    const titles = run('sort=title').map((t) => t.title);
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  });

  it('analyst: unassigned tickets always last', () => {
    expect(run('sort=analyst').slice(-3).every((t) => t.assignedAnalystId === null)).toBe(true);
    expect(run('sort=analyst&dir=desc').slice(-3).every((t) => t.assignedAnalystId === null)).toBe(true);
  });
});

describe('URL parameters', () => {
  it.each(['status=bogus', 'priority=urgent', 'sort=drop table', 'dir=sideways', 'analyst=AN-999', 'status=%E0%A4%A', 'category=', '&&&=='])(
    'ignores invalid input safely: %s',
    (qs) => expect(run(qs)).toHaveLength(24),
  );

  it('caps search length', () => {
    expect(parseTicketQuery(new URLSearchParams(`search=${'a'.repeat(500)}`), analysts).search).toHaveLength(100);
  });

  it('round-trips a query as readable parameters, omitting defaults', () => {
    const query: TicketQuery = {
      ...EMPTY_QUERY,
      search: ' lab ',
      status: 'In Progress',
      priority: 'High',
      category: 'Interface / HL7',
      department: 'Laboratory',
      analyst: 'AN-103',
      sort: 'priority',
      dir: 'desc',
    };
    const serialized = serializeTicketQuery(query).toString();
    expect(serialized).toBe(
      'search=lab&status=in-progress&priority=high&category=interface-hl7&department=laboratory&analyst=an-103&sort=priority',
    );
    expect(parseTicketQuery(new URLSearchParams(serialized), analysts)).toEqual({ ...query, search: 'lab' });
    expect(serializeTicketQuery(EMPTY_QUERY).toString()).toBe('');
  });

  it('counts active filters including search', () => {
    expect(countActiveFilters(EMPTY_QUERY)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_QUERY, search: 'lab', priority: 'High' })).toBe(2);
  });
});
