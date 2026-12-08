import { migrate } from '../db/migrate';
import { createPool } from '../db/pool';
import { ensureDatabaseExists } from '../db/seed';
import { testDatabaseUrl } from './testDatabase';

/** Creates (if needed) and migrates the integration-test database once per run. */
export default async function setup(): Promise<void> {
  const url = testDatabaseUrl();
  await ensureDatabaseExists(url);
  const db = createPool(url, { max: 1 });
  try {
    await migrate(db);
  } finally {
    await db.end();
  }
}
