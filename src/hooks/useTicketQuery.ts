import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Analyst } from '../types/ticket';
import {
  EMPTY_QUERY,
  countActiveFilters,
  parseTicketQuery,
  serializeTicketQuery,
  type TicketQuery,
} from '../utils/ticketQuery';

/** How many recently written URLs to remember while the router catches up. */
const RECENT_WRITES = 20;

/**
 * Ticket queue state mirrored into the URL, so a filtered view survives
 * refresh, works with Back/Forward, and can be shared as a link.
 *
 * The query itself lives in React state and updates synchronously, so typing
 * and filter changes never wait for the router. The URL follows. When the URL
 * changes for another reason (a nav link, Back/Forward), the hook adopts it.
 */
export function useTicketQuery(analysts: Analyst[]) {
  const [searchParams, setSearchParams] = useSearchParams();
  const url = searchParams.toString();

  const [query, setQuery] = useState<TicketQuery>(() => parseTicketQuery(searchParams, analysts));
  const [seenUrl, setSeenUrl] = useState(url);
  const [recentWrites, setRecentWrites] = useState<string[]>([]);

  // React's recommended "adjust state on prop change" pattern (no effect needed).
  if (url !== seenUrl) {
    setSeenUrl(url);
    const landed = recentWrites.indexOf(url);
    if (landed >= 0) {
      // One of our own writes landed; anything written before it is settled.
      setRecentWrites(recentWrites.slice(landed + 1));
    } else {
      setQuery(parseTicketQuery(searchParams, analysts));
      setRecentWrites([]);
    }
  }

  const commit = useCallback(
    (next: TicketQuery) => {
      const nextUrl = serializeTicketQuery(next).toString();
      setQuery(next);
      setRecentWrites((writes) => [...writes.slice(-(RECENT_WRITES - 1)), nextUrl]);
      // Replace rather than push so typing and filter tweaks don't flood history;
      // keep the scroll position while the queue updates in place.
      setSearchParams(nextUrl, { replace: true, preventScrollReset: true });
    },
    [setSearchParams],
  );

  const updateQuery = useCallback((patch: Partial<TicketQuery>) => commit({ ...query, ...patch }), [commit, query]);

  /** Clears search and filters but keeps the chosen sort order. */
  const clearFilters = useCallback(
    () => commit({ ...EMPTY_QUERY, sort: query.sort, dir: query.dir }),
    [commit, query.sort, query.dir],
  );

  return { query, updateQuery, clearFilters, activeFilterCount: countActiveFilters(query) };
}
