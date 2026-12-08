import type { FastifyServerOptions } from 'fastify';

/**
 * Server log settings. Request bodies (which carry the password at sign-in)
 * are never logged, and headers that could carry credentials or session
 * tokens are redacted. Sign-in events are logged by account id only.
 */
export function loggerOptions(level = 'info', stream?: { write: (line: string) => void }): FastifyServerOptions['logger'] {
  return {
    level,
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    ...(stream ? { stream } : {}),
  };
}
