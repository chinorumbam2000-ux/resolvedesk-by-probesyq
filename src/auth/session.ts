import { redirect } from 'react-router';
import { IS_DEMO } from '../config/runtime';
import { AuthenticationRequiredError, ticketService } from '../services/ticketService';
import type { AuthUser } from './permissions';

/**
 * The signed-in user, as the browser knows it.
 *
 * The session itself lives on the server and its token in an HttpOnly cookie
 * that scripts cannot read; nothing about it is kept in localStorage or
 * sessionStorage. This module only remembers, for the life of the page, who
 * the server said is signed in, so each navigation does not ask again. Every
 * API request is still authenticated by the server; if the session has ended,
 * the request fails with 401 and the user is sent to sign in.
 */

let current: Promise<AuthUser | null> | null = null;

/** Who is signed in (asks the server once per page load). */
export function loadSession(): Promise<AuthUser | null> {
  current ??= ticketService.getSession().catch((error: unknown) => {
    current = null;
    throw error;
  });
  return current;
}

/** Records the user after signing in. */
export function rememberSession(user: AuthUser): void {
  current = Promise.resolve(user);
}

/** Forgets the user (signed out, or the server reported the session ended). */
export function forgetSession(): void {
  current = null;
}

/** The sign-in page; in the static recruiter demo, the role selector that replaces it. */
export const SIGN_IN_PATH = IS_DEMO ? '/explore' : '/sign-in';

/**
 * A safe place to return to after signing in: a path on this site only (never
 * another origin, which would make the sign-in page an open redirect).
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  if (value === SIGN_IN_PATH || value.startsWith(`${SIGN_IN_PATH}?`) || value.startsWith(`${SIGN_IN_PATH}/`)) return null;
  return value;
}

/** The sign-in page, returning to `url` afterwards. `expired` explains that the session ended. */
export function signInPath(url: string | URL, expired = false): string {
  const { pathname, search } = new URL(url, 'http://resolvedesk.invalid');
  const params = new URLSearchParams();
  const next = safeNextPath(`${pathname}${search}`);
  if (next && next !== '/') params.set('next', next);
  if (expired) params.set('reason', 'expired');
  const query = params.toString();
  return query ? `${SIGN_IN_PATH}?${query}` : SIGN_IN_PATH;
}

/** For loaders: the signed-in user, or a redirect to the sign-in page. */
export async function requireUser(request: Request): Promise<AuthUser> {
  const user = await loadSession();
  if (!user) throw redirect(signInPath(request.url));
  return user;
}

/**
 * Runs a loader's data requests; if the session ends meanwhile (401), sends
 * the user to sign in, then back here.
 */
export async function withSession<T>(request: Request, load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      forgetSession();
      throw redirect(signInPath(request.url, true));
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// "Your session has ended" while working on a form
// ---------------------------------------------------------------------------

const sessionEvents = new EventTarget();
const SESSION_ENDED = 'session-ended';

/**
 * Called when a change could not be saved because the session ended. The
 * application shell then asks the user to sign in again in place, so the
 * open form (and what they typed) stays on screen.
 */
export function notifySessionEnded(): void {
  sessionEvents.dispatchEvent(new Event(SESSION_ENDED));
}

export function onSessionEnded(listener: () => void): () => void {
  sessionEvents.addEventListener(SESSION_ENDED, listener);
  return () => sessionEvents.removeEventListener(SESSION_ENDED, listener);
}
