# Development

How to set up, run, test and build ResolveDesk locally, plus notes for a future deployment.

## Prerequisites

- Node.js 22.12 or later (with npm)
- Docker, for the local PostgreSQL 17 container (Docker Desktop on Windows or macOS)

## First-time setup

```bash
npm install
cp .env.example .env        # then edit .env (see below)
npm run db:up               # start PostgreSQL in Docker (127.0.0.1:5433)
npm run db:setup            # create the database, migrate, seed synthetic data and demo accounts
```

Then, in two terminals:

```bash
npm run dev:api             # API on http://127.0.0.1:3001 (restarts on code changes)
npm run dev                 # app on http://localhost:5173 (proxies /api to the API)
```

Open http://localhost:5173 and sign in with a demo account (listed in the [README](../README.md#getting-started))
using the password you set in `DEMO_USER_PASSWORD`.

## Environment variables

`.env` is git-ignored and must never be committed. `.env.example` lists every setting with placeholders.

| Variable | Required | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | yes | Password for the local database container. Choose your own. |
| `POSTGRES_USER`, `POSTGRES_DB` | no | Database user and name (default `resolvedesk`). |
| `POSTGRES_PORT` | no | Host port for the container (default **5433**, to avoid clashing with a local PostgreSQL on 5432). |
| `DATABASE_URL` | yes | Connection URL used by the API and the database commands. Use the same user, password and port as above. |
| `DEMO_USER_PASSWORD` | for seeding | Password given to every demo account when seeding (12+ characters). Hashed before storage, never printed. |
| `TEST_DATABASE_URL` | for `npm run test:db` | A separate database whose name must end in `_test`. The tests erase and re-seed it. |
| `API_HOST`, `API_PORT` | no | Where the API listens (default `127.0.0.1:3001`; `PORT` is also accepted). |
| `SESSION_IDLE_MINUTES`, `SESSION_MAX_HOURS` | no | Session idle timeout (default 30) and absolute lifetime (default 12). |
| `COOKIE_SECURE` | no | `true` to send the session cookie over HTTPS only outside production (always on in production). |
| `CORS_ORIGINS` | no | Extra browser origins allowed to call the API, comma-separated. Leave empty normally. |
| `LOG_LEVEL` | no | Server log level (default `info`). |

Less common: `API_PROXY_TARGET` (where Vite forwards `/api` in development), `SERVE_CLIENT` / `CLIENT_DIR`
(serve a built frontend from the API outside production), `ALLOW_DB_RESET=true` (allow `db:reset` against a
non-local host; never set this for a shared database).

## Database commands

| Command | What it does |
| --- | --- |
| `npm run db:up` / `npm run db:down` | Start / stop the PostgreSQL container. Data persists in a Docker volume. |
| `npm run db:setup` | Create the database if needed, apply migrations, seed empty tables, create demo accounts if there are none. Safe to re-run. |
| `npm run db:migrate` | Apply pending migrations only. |
| `npm run db:seed` | Load the synthetic seed into an empty database (and demo accounts if there are none). |
| `npm run db:reset` | **Development only.** Erase all tickets, accounts and sessions and restore the seed. Refuses to run with `NODE_ENV=production` or against a non-local database. |

Migrations are numbered SQL files in `server/db/migrations/`. Never edit one that has been applied (the
runner checks SHA-256 checksums and refuses to start); add a new numbered file instead.

To change the demo password, update `DEMO_USER_PASSWORD` and run `npm run db:reset` (this also restores the
seed tickets).

## Testing

```bash
npm test            # unit tests (Vitest): workflow rules, intake, schema checks, metrics, queue, HTTP client, routes, permissions
npm run test:db     # integration tests against a real PostgreSQL test database (needs npm run db:up)
npm run test:all    # both
```

The integration tests create and migrate the database in `TEST_DATABASE_URL` automatically and refuse to run
unless its name ends in `_test`. They never touch the development database.

## Code quality and build

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript project check (frontend, server and tooling). |
| `npm run lint` | Lint with oxlint. |
| `npm run build` | Type-check, build the frontend to `dist/` and the server to `dist-server/`. |
| `npm start` | Run the built server in production mode: the API and the built app on one origin (http://127.0.0.1:3001 by default). |
| `npm run dev:demo` / `npm run build:demo` / `npm run preview:demo` | The static recruiter demo: run it, build it to `dist-demo/`, or serve the build. No API, database or `.env` needed. See [recruiter-demo.md](recruiter-demo.md). |

## Troubleshooting

- **`POSTGRES_PASSWORD` / `DATABASE_URL is not set`:** create `.env` from `.env.example` and fill in the
  placeholders.
- **`DEMO_USER_PASSWORD is not set`:** choose a demo password (12+ characters) in `.env`, then re-run
  `npm run db:setup`.
- **Port 5433 or 3001 already in use:** change `POSTGRES_PORT` (and the port in both database URLs) or
  `API_PORT`.
- **"ResolveDesk is unavailable" in the browser:** the API is not running, or cannot reach the database. Check
  `npm run dev:api` and `npm run db:up`; `http://127.0.0.1:3001/api/health` answers 503 when the database is
  down.

## Deployment notes

The full-stack application has not been deployed publicly yet. (The static recruiter demo is published to
GitHub Pages; see [recruiter-demo.md](recruiter-demo.md). It needs none of the points below.) These points will
matter when the full application is deployed:

- **Build and start:** `npm run build`, then `npm start`. `NODE_ENV` defaults to `production`, which serves
  the built frontend from the API, forces `Secure` cookies and disables `db:reset`. Set `API_HOST=0.0.0.0` in
  a container, and `API_PORT` or `PORT` as the platform requires.
- **HTTPS is required.** In production the session cookie is `Secure` with the `__Host-` prefix, so browsers
  only keep it over HTTPS. Terminate TLS at the platform or a reverse proxy, and set
  `Strict-Transport-Security` there.
- **Reverse proxy (decision needed before deploying).** The server does not currently enable Fastify's
  `trustProxy`. Behind a TLS-terminating proxy it therefore sees `http` and the proxy's address. The
  same-origin check would then refuse every change (the browser sends an `https://` Origin), unless the public
  origin is listed in `CORS_ORIGINS`, and the sign-in rate limit would count all users as one address. The
  fix is to enable `trustProxy` for the specific proxy in front of the app.
- **Database:** a managed PostgreSQL 17 database, reached through `DATABASE_URL` (add `?sslmode=require` or the
  provider's equivalent).
- **Migrations:** the database commands run through `tsx`, a development dependency. Run `npm run db:migrate`
  as a release step from an environment that has dev dependencies installed (for example, the build step),
  or add a compiled migration entry point.
- **Demo accounts:** a public demonstration needs `DEMO_USER_PASSWORD` set when seeding, and a decision on how
  evaluators get the password (for example, published alongside the demo, given that the data is synthetic).
- **Health check:** `GET /api/health` returns 200 when the database is reachable and 503 otherwise.
- **Logs:** written to stdout as JSON. Cookie and authorization headers are already redacted.
- **Rate limiting** is per process and in memory. A multi-instance deployment would need a shared store.
