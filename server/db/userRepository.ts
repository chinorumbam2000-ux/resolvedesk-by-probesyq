import { isUserRole, type AuthUser, type UserRole } from '../../src/auth/permissions';
import type { UserSummary } from '../../src/services/apiContract';
import type { Queryable } from './pool';

/**
 * User accounts and sessions. Parameterized SQL only. Password hashes are
 * read only by the sign-in check and never leave the server; every row is
 * checked before use (stored data is untrusted).
 */

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  job_title: string;
  analyst_id: string | null;
}

/**
 * The account as the application uses it, or null if the stored row is not
 * usable (unknown role, or an analyst account without a support-team profile).
 */
function toAuthUser(row: UserRow): AuthUser | null {
  if (!isUserRole(row.role)) return null;
  if (row.role === 'analyst' && !row.analyst_id) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    jobTitle: row.job_title,
    analystId: row.analyst_id,
  };
}

const USER_COLUMNS = `u.id, u.email, u.display_name, u.role, u.job_title, a.id AS analyst_id`;

/** Normalizes a sign-in name the way it is stored. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export interface SignInRecord {
  user: AuthUser;
  passwordHash: string;
}

/** An active, usable account and its password hash, for the sign-in check only. */
export async function findUserForSignIn(db: Queryable, email: string): Promise<SignInRecord | null> {
  const { rows } = await db.query<UserRow & { password_hash: string }>(
    `SELECT ${USER_COLUMNS}, u.password_hash
       FROM users u LEFT JOIN analysts a ON a.auth_subject = u.id
      WHERE u.email = $1 AND u.active`,
    [normalizeEmail(email)],
  );
  const user = rows[0] ? toAuthUser(rows[0]) : null;
  return user ? { user, passwordHash: rows[0].password_hash } : null;
}

export async function listUsers(db: Queryable): Promise<UserSummary[]> {
  const { rows } = await db.query<UserRow & { active: boolean; created_at: string }>(
    `SELECT ${USER_COLUMNS}, u.active, u.created_at
       FROM users u LEFT JOIN analysts a ON a.auth_subject = u.id
      ORDER BY u.role, u.display_name`,
  );
  return rows.flatMap((row) => {
    const user = toAuthUser(row);
    return user ? [{ ...user, active: row.active, createdAt: new Date(row.created_at).toISOString() }] : [];
  });
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export interface SessionTimes {
  now: Date;
  expiresAt: Date;
  absoluteExpiresAt: Date;
}

export async function insertSession(db: Queryable, tokenHash: Buffer, userId: string, times: SessionTimes): Promise<void> {
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, created_at, last_seen_at, expires_at, absolute_expires_at)
     VALUES ($1, $2, $3, $3, $4, $5)`,
    [tokenHash, userId, times.now, times.expiresAt, times.absoluteExpiresAt],
  );
}

/**
 * Validates a session and extends its idle expiry, in one statement. Returns
 * the signed-in account, or null if the session is unknown, expired, or its
 * account is inactive or unusable.
 */
export async function touchSession(db: Queryable, tokenHash: Buffer, now: Date, idleMs: number): Promise<AuthUser | null> {
  const { rows } = await db.query<UserRow>(
    `UPDATE sessions s
        SET last_seen_at = $2,
            expires_at = least($2::timestamptz + make_interval(secs => $3::double precision / 1000), s.absolute_expires_at)
       FROM users u LEFT JOIN analysts a ON a.auth_subject = u.id
      WHERE s.token_hash = $1 AND s.user_id = u.id AND u.active
        AND s.expires_at > $2 AND s.absolute_expires_at > $2
      RETURNING ${USER_COLUMNS}`,
    [tokenHash, now, idleMs],
  );
  return rows[0] ? toAuthUser(rows[0]) : null;
}

export async function deleteSession(db: Queryable, tokenHash: Buffer): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

/** Removes sessions that can no longer be used. */
export async function deleteExpiredSessions(db: Queryable, now: Date): Promise<number> {
  const { rowCount } = await db.query('DELETE FROM sessions WHERE expires_at <= $1 OR absolute_expires_at <= $1', [now]);
  return rowCount ?? 0;
}

export type { UserRole, UserSummary };
