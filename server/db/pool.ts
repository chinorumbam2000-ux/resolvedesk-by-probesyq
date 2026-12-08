import pg from 'pg';

/**
 * PostgreSQL access. Every query in the server goes through `pg` with
 * parameter placeholders ($1, $2, ...); values are never concatenated into SQL.
 */

export type Db = pg.Pool;
export type DbClient = pg.PoolClient;
/** Anything that can run a query: the pool, or a client inside a transaction. */
export type Queryable = Pick<pg.Pool, 'query'> | Pick<pg.PoolClient, 'query'>;

// Return timestamptz values as strings; the repository normalizes them to ISO 8601.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (value) => value);

export function createPool(connectionString: string, options: { max?: number } = {}): Db {
  const pool = new pg.Pool({
    connectionString,
    max: options.max ?? 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    // A safety net so a stuck query cannot hold a request open indefinitely.
    statement_timeout: 15_000,
    application_name: 'resolvedesk',
  });
  // An idle client losing its connection (for example, the database restarting)
  // must not crash the process; the next query reports the failure instead.
  pool.on('error', (error) => console.error(`ResolveDesk: idle database connection error (${error.message})`));
  return pool;
}

/**
 * Runs `work` in a transaction on one connection: COMMIT if it resolves,
 * ROLLBACK if it throws (the error is re-thrown), so a change is saved
 * entirely or not at all.
 */
export async function withTransaction<T>(db: Db, work: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      broken = true; // the connection itself failed; discard it rather than reuse it
    }
    throw error;
  } finally {
    client.release(broken);
  }
}

const UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'EPIPE',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
  '53300', // too_many_connections
  '3D000', // invalid_catalog_name (database does not exist)
]);

/** True when an error means the database could not be reached, rather than a bad query. */
export function isDatabaseUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  if (typeof code === 'string' && UNAVAILABLE_CODES.has(code)) return true;
  if (error instanceof AggregateError) return error.errors.some(isDatabaseUnavailable);
  return (
    typeof message === 'string' &&
    /Connection terminated|connection timeout|timeout exceeded when trying to connect|Client has encountered a connection error/i.test(
      message,
    )
  );
}

/** True when an error is a serialization or lock conflict worth reporting as "changed meanwhile". */
export function isConcurrencyConflict(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === '40001' || code === '40P01' || code === '23505';
}
