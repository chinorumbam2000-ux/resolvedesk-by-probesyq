import { loadEnvFile } from '../config';

/**
 * The isolated integration-test database. Tests erase it freely, so this
 * refuses anything whose database name does not end in `_test`, and anything
 * that names the same database as DATABASE_URL (development data).
 */
export function testDatabaseUrl(): string {
  loadEnvFile();
  const value = process.env.TEST_DATABASE_URL?.trim();
  if (!value) {
    throw new Error('TEST_DATABASE_URL is not set. Add it to .env (see .env.example); its database name must end in _test.');
  }
  const url = new URL(value);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run integration tests against "${name}": the test database name must end in _test.`);
  }
  const dev = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
  if (dev && dev.host === url.host && dev.pathname === url.pathname) {
    throw new Error('TEST_DATABASE_URL must name a different database from DATABASE_URL.');
  }
  return value;
}
