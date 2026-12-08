import { defineConfig } from 'vitest/config';

// Integration tests (`npm run test:db`) against a real PostgreSQL database:
// the one named by TEST_DATABASE_URL, which must end in `_test`. It is
// created and migrated if needed, then erased and re-seeded before each test.
// The development database is never touched. Files run one at a time because
// they share that database.
export default defineConfig({
  test: {
    include: ['server/**/*.db.test.ts'],
    environment: 'node',
    globalSetup: ['server/test/globalSetup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
