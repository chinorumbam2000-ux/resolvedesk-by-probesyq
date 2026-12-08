/**
 * A baseline defence against password guessing: failed sign-ins are counted
 * per account-and-address and per address over a sliding window, and further
 * attempts are refused (HTTP 429) until the window passes.
 *
 * Limitations (documented in the README): counters live in this process's
 * memory, so they reset when the server restarts and are not shared between
 * several server processes; the address is the connection's address (or the
 * proxy's, unless a trusted proxy is configured). A production system would
 * use a shared store, monitoring and alerting, and stronger factors.
 */

export interface SignInLimiterOptions {
  /** Failures allowed for one account from one address within the window. */
  maxPerAccount?: number;
  /** Failures allowed from one address (any accounts) within the window. */
  maxPerAddress?: number;
  windowMs?: number;
  now?: () => number;
}

/** Upper bound on tracked keys, so a flood of distinct addresses cannot exhaust memory. */
const MAX_KEYS = 10_000;

export function createSignInLimiter({
  maxPerAccount = 5,
  maxPerAddress = 20,
  windowMs = 15 * 60 * 1000,
  now = Date.now,
}: SignInLimiterOptions = {}) {
  const failures = new Map<string, number[]>();

  const recent = (key: string, at: number) => {
    const kept = (failures.get(key) ?? []).filter((t) => t > at - windowMs);
    if (kept.length) failures.set(key, kept);
    else failures.delete(key);
    return kept;
  };

  const prune = (at: number) => {
    if (failures.size < MAX_KEYS) return;
    for (const key of [...failures.keys()]) recent(key, at);
    // Still full: drop the oldest entries.
    for (const key of [...failures.keys()].slice(0, failures.size - MAX_KEYS / 2)) failures.delete(key);
  };

  const keys = (address: string, email: string) => ({ account: `a:${address}|${email}`, address: `i:${address}` });

  return {
    /** Seconds until another attempt is allowed; 0 if allowed now. */
    retryAfter(address: string, email: string): number {
      const at = now();
      const k = keys(address, email);
      const limited = [
        [recent(k.account, at), maxPerAccount],
        [recent(k.address, at), maxPerAddress],
      ] as const;
      let wait = 0;
      for (const [times, max] of limited) {
        if (times.length >= max) wait = Math.max(wait, times[times.length - max] + windowMs - at);
      }
      return wait > 0 ? Math.ceil(wait / 1000) : 0;
    },

    recordFailure(address: string, email: string): void {
      const at = now();
      prune(at);
      const k = keys(address, email);
      for (const key of [k.account, k.address]) failures.set(key, [...recent(key, at), at]);
    },

    /** A successful sign-in clears that account's failures from this address. */
    recordSuccess(address: string, email: string): void {
      failures.delete(keys(address, email).account);
    },
  };
}

export type SignInLimiter = ReturnType<typeof createSignInLimiter>;
