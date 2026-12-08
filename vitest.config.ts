import { defineConfig } from 'vitest/config';

// Unit tests (`npm test`): the shared domain logic, the browser ticket service
// and route helpers. No database or network is needed.
// Database integration tests have their own config: vitest.db.config.ts.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
