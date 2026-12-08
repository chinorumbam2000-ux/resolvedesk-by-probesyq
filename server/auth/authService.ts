import { createHash, randomBytes } from 'node:crypto';
import type { AuthUser } from '../../src/auth/permissions';
import type { Db } from '../db/pool';
import * as users from '../db/userRepository';
import { PASSWORD_MAX_LENGTH, verifyAgainstDummy, verifyPassword } from './passwords';
import { createSignInLimiter, type SignInLimiter } from './rateLimit';

/**
 * Server-side sessions.
 *
 * Signing in creates a random 256-bit session token. The browser keeps it in
 * an HttpOnly cookie (set by server/app.ts); the database keeps only its
 * SHA-256 hash, so a copy of the sessions table cannot be used to sign in.
 * Every request looks the session up again: the browser's claims about who
 * it is are never trusted. Sessions end after a period of inactivity, after
 * an absolute lifetime, or when the user signs out (the row is deleted).
 */

export interface AuthServiceOptions {
  db: Db;
  /** Inactivity timeout. */
  idleMinutes?: number;
  /** Maximum session lifetime, however active. */
  absoluteHours?: number;
  limiter?: SignInLimiter;
  now?: () => Date;
}

export type SignInResult =
  | { ok: true; user: AuthUser; token: string }
  | { ok: false; reason: 'invalid_credentials' }
  | { ok: false; reason: 'too_many_attempts'; retryAfterSeconds: number };

const TOKEN_BYTES = 32;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

export const hashToken = (token: string): Buffer => createHash('sha256').update(token).digest();

export function createAuthService({ db, idleMinutes = 60, absoluteHours = 12, limiter = createSignInLimiter(), now = () => new Date() }: AuthServiceOptions) {
  const idleMs = idleMinutes * 60_000;
  const absoluteMs = absoluteHours * 3_600_000;

  return {
    idleMinutes,

    /**
     * Checks the credentials and, if they are correct, starts a new session.
     * Unknown accounts, inactive accounts and wrong passwords get the same
     * answer, after the same amount of work.
     */
    async signIn(email: string, password: string, address: string): Promise<SignInResult> {
      const login = users.normalizeEmail(email);
      const retryAfterSeconds = limiter.retryAfter(address, login);
      if (retryAfterSeconds > 0) return { ok: false, reason: 'too_many_attempts', retryAfterSeconds };

      const record = login && password.length <= PASSWORD_MAX_LENGTH ? await users.findUserForSignIn(db, login) : null;
      const valid = record ? await verifyPassword(password, record.passwordHash) : await verifyAgainstDummy(password);
      if (!record || !valid) {
        limiter.recordFailure(address, login);
        return { ok: false, reason: 'invalid_credentials' };
      }
      limiter.recordSuccess(address, login);

      const at = now();
      const token = randomBytes(TOKEN_BYTES).toString('base64url');
      const absoluteExpiresAt = new Date(at.getTime() + absoluteMs);
      const expiresAt = new Date(Math.min(at.getTime() + idleMs, absoluteExpiresAt.getTime()));
      await users.deleteExpiredSessions(db, at);
      await users.insertSession(db, hashToken(token), record.user.id, { now: at, expiresAt, absoluteExpiresAt });
      return { ok: true, user: record.user, token };
    },

    /** The account a session token belongs to, or null (unknown, expired or signed out). Extends the idle expiry. */
    async authenticate(token: string | undefined): Promise<AuthUser | null> {
      if (!token || !TOKEN_FORMAT.test(token)) return null;
      return users.touchSession(db, hashToken(token), now(), idleMs);
    },

    /** Ends the session on the server. Safe to call with an unknown or missing token. */
    async signOut(token: string | undefined): Promise<void> {
      if (!token || !TOKEN_FORMAT.test(token)) return;
      await users.deleteSession(db, hashToken(token));
    },

    listUsers: () => users.listUsers(db),
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
