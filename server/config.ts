import { fileURLToPath } from 'node:url';

/**
 * Server configuration, read from environment variables only. Secrets (the
 * database password inside DATABASE_URL) are never committed: local values
 * live in a git-ignored `.env` file created from `.env.example`.
 */

export interface ServerConfig {
  databaseUrl: string;
  host: string;
  port: number;
  /** Browser origins allowed to call the API cross-origin. Empty: same-origin only. */
  corsOrigins: string[];
  /** Sessions end after this many minutes without activity. */
  sessionIdleMinutes: number;
  /** Sessions end this many hours after sign-in, however active. */
  sessionMaxHours: number;
  /** Send the session cookie over HTTPS only (Secure, __Host- prefix). Always on in production. */
  secureCookies: boolean;
  /** Serve the built frontend (dist/) from the API server (production mode). */
  serveClient: boolean;
  clientDir: string;
  production: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/** Loads `.env` from the working directory if present. Variables already set in the environment win. */
export function loadEnvFile(path = '.env'): void {
  try {
    process.loadEnvFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export function requireDatabaseUrl(env: NodeJS.ProcessEnv = process.env, name = 'DATABASE_URL'): string {
  const value = env[name]?.trim();
  if (!value) throw new ConfigError(`${name} is not set. Copy .env.example to .env and fill it in (see README).`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`${name} is not a valid connection URL.`);
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new ConfigError(`${name} must be a postgres:// URL.`);
  }
  return value;
}

function positiveNumber(value: string | undefined, fallback: number, name: string, max: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > max) throw new ConfigError(`${name} must be a number between 0 and ${max}.`);
  return n;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.API_PORT ?? env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError('API_PORT must be a port number.');

  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  for (const origin of corsOrigins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new ConfigError(`CORS_ORIGINS contains an invalid origin: ${origin}`);
    }
    if (parsed.origin !== origin) throw new ConfigError(`CORS_ORIGINS entries must be bare origins such as https://example.org (got ${origin}).`);
  }

  const sessionIdleMinutes = positiveNumber(env.SESSION_IDLE_MINUTES, 30, 'SESSION_IDLE_MINUTES', 24 * 60);
  const sessionMaxHours = positiveNumber(env.SESSION_MAX_HOURS, 12, 'SESSION_MAX_HOURS', 7 * 24);
  if (sessionIdleMinutes > sessionMaxHours * 60) throw new ConfigError('SESSION_IDLE_MINUTES cannot exceed SESSION_MAX_HOURS.');

  return {
    databaseUrl: requireDatabaseUrl(env),
    host: env.API_HOST?.trim() || '127.0.0.1',
    port,
    corsOrigins,
    sessionIdleMinutes,
    sessionMaxHours,
    secureCookies: production || env.COOKIE_SECURE === 'true',
    serveClient: production || env.SERVE_CLIENT === 'true',
    clientDir: env.CLIENT_DIR?.trim() || fileURLToPath(new URL('../dist/', import.meta.url)),
    production,
  };
}
