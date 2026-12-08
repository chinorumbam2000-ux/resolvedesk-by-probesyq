import { buildApp } from './app';
import { createAuthService } from './auth/authService';
import { loadConfig, loadEnvFile } from './config';
import { createPool } from './db/pool';
import { loggerOptions } from './logging';
import { createTicketCommands } from './ticketCommands';

/**
 * Starts the ResolveDesk API (and, in production, serves the built frontend).
 * Configuration comes from the environment / .env; see .env.example.
 */

loadEnvFile();
const config = loadConfig();
const db = createPool(config.databaseUrl);
const commands = createTicketCommands({ db });
const auth = createAuthService({ db, idleMinutes: config.sessionIdleMinutes, absoluteHours: config.sessionMaxHours });

const app = buildApp({
  commands,
  auth,
  db,
  secureCookies: config.secureCookies,
  corsOrigins: config.corsOrigins,
  clientDir: config.serveClient ? config.clientDir : null,
  logger: loggerOptions(process.env.LOG_LEVEL ?? 'info'),
});

const shutdown = async (signal: string) => {
  app.log.info(`${signal} received; shutting down`);
  await app.close();
  await db.end();
  process.exit(0);
};
process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  await db.end();
  process.exit(1);
}
