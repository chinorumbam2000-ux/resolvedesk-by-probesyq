# Architecture

ResolveDesk is a single web application with three parts: a React frontend, a Fastify API, and a PostgreSQL
database. The API is the only component that reads or writes the database, and it is the authority on who
may do what.

```text
 Browser: React + TypeScript UI
   pages, dialogs, queue filtering
        │  route loaders and actions
        ▼
 Ticket service (src/services/ticketService.ts)
   HTTP client: no ticket data or session token kept in the browser
        │  JSON over HTTP, same origin (/api/...), HttpOnly session cookie
        ▼
 Fastify API (server/)
   session check → permission check → workflow command
        │  shared workflow rules (src/utils/) + one transaction per change
        ▼
 PostgreSQL 17
   users · sessions · analysts · tickets · investigation_notes · escalations · activity_events
```

## Frontend

React 19 with React Router's data router. Each page has a **loader** that fetches what it shows before it
renders, and changes go through route **actions** or the ticket service. The UI is responsive (desktop,
tablet and phone layouts) and built with Tailwind CSS.

The browser does not store ticket data. Every page load reads from the API, so two people, two tabs or two
devices always see the database's current state. The only thing the browser remembers, in memory for the
life of the page, is who is signed in.

Queue filtering, sorting and search run in the browser on the loaded queue, with the state mirrored in the
URL so a filtered view can be refreshed, bookmarked or shared.

## Ticket service

`src/services/ticketService.ts` is the browser's single data-access boundary. It calls the API, checks the
shape of every response, and turns HTTP failures into typed errors (not signed in, not permitted, validation
failed, conflict, unavailable). Pages never call `fetch` or touch storage directly. The request and response
types are shared with the server in `src/services/apiContract.ts`.

## API

The Fastify server (`server/app.ts`) exposes domain endpoints only: create, assign, change status or
priority, add a note, escalate, resume, resolve and close. There is deliberately no generic "update ticket"
endpoint, so every change goes through its workflow rule.

| Method | Path | Purpose | Permission |
| --- | --- | --- | --- |
| GET | `/api/health` | Database reachable? | public |
| POST | `/api/session` | Sign in (`{ email, password }`) | public |
| GET | `/api/session` | The signed-in user, or `null` | public |
| DELETE | `/api/session` | Sign out | signed in |
| GET | `/api/my/tickets`, `/api/my/tickets/:id` | The requester's own tickets (requester view) | `ticket:view_own` |
| GET | `/api/tickets`, `/api/tickets/:id` | All tickets, or one ticket | `ticket:view_all` |
| GET | `/api/analysts` | Support team | `ticket:view_all` |
| GET | `/api/users` | User accounts, without credentials | `user:view` |
| POST | `/api/tickets` | Create a ticket | `ticket:create` |
| POST | `/api/tickets/:id/assignment` | Assign or reassign | `ticket:assign` |
| POST | `/api/tickets/:id/status` | Change status | `ticket:change_status` |
| POST | `/api/tickets/:id/priority` | Change priority | `ticket:change_priority` |
| POST | `/api/tickets/:id/notes` | Add an investigation note | `ticket:add_note` |
| POST | `/api/tickets/:id/escalations` | Escalate | `ticket:escalate` |
| POST | `/api/tickets/:id/resume` | Resume investigation after escalation | `ticket:resume` |
| POST | `/api/tickets/:id/resolution` | Resolve (root cause, corrective action, validation) | `ticket:resolve` |
| POST | `/api/tickets/:id/closure` | Close after review | `ticket:close` |

| Status | Meaning |
| --- | --- |
| 200 / 201 / 204 | Success |
| 400 | Malformed request |
| 401 | Not signed in, or the session has ended |
| 403 | The role does not allow this ("You do not have permission to perform this action.") |
| 404 | Unknown ticket |
| 409 | The ticket changed since the form was opened |
| 413 | Request too large |
| 422 | A workflow rule refused the change (field-level messages included) |
| 429 | Too many failed sign-in attempts (`Retry-After` gives the wait) |
| 503 | Database unavailable |

Errors are JSON (`{ error: { code, message }, errors? }`, where `errors` holds field-level messages) and never include stack traces or internal
details. In production the same server also serves the built frontend, so the app and API share one origin.

## Shared workflow rules

The workflow is defined once, as pure TypeScript functions in `src/utils/`:

- `ticketIntake.ts`: what a valid new ticket looks like, including the patient-identifier safeguard;
- `ticketWorkflow.ts`: the status lifecycle, which actions a ticket allows, and how each action changes it;
- `ticketAction.ts`: applying an action to a ticket's current state, with the stale-form check and the
  validity checks on the result (run by the API in its transaction, and by the recruiter demo's store);
- `ticketSchema.ts`: consistency rules every stored ticket must satisfy.

The browser uses these functions to show errors as the user types. The API runs the same functions on every
request against the ticket as it is in the database, and never trusts what the browser says the ticket
looks like. See [support-workflow.md](support-workflow.md) for the rules themselves.

## Recruiter demo build

A separate static build (`npm run build:demo`) replaces the HTTP ticket service with an in-memory store of the
synthetic seed data, so the same pages run on GitHub Pages without the API or database. It reuses the shared
workflow, intake and permission rules above. See [recruiter-demo.md](recruiter-demo.md).

## Authentication and sessions

- Users sign in with email and password. Passwords are stored only as scrypt hashes.
- A successful sign-in creates a server-side session: a random 256-bit token is sent to the browser in an
  HttpOnly cookie, and the database stores only a SHA-256 hash of it. A stolen copy of the `sessions` table
  therefore cannot be used to sign in.
- Each request looks the session up, checks its idle and absolute expiry, extends the idle window, and loads
  the user, all in one query.
- Signing out deletes the session row.

Details are in [security.md](security.md).

## Role-based access control

Roles and permissions are defined once in `src/auth/permissions.ts`, shared by the server and the browser:

| Permission | Requester | Application Analyst | Support Administrator |
| --- | :---: | :---: | :---: |
| Create a ticket (as themself) | ✓ | ✓ | ✓ |
| Create a ticket for someone else | | ✓ | ✓ |
| View their own tickets (requester view) | ✓ | | |
| View every ticket and the queue | | ✓ | ✓ |
| Assign, change status or priority, add notes, escalate, resume, resolve, close | | ✓ | ✓ |
| View user accounts (read-only) | | | ✓ |

Enforcement happens on the server, in two layers:

1. every route declares the permission it needs, and a request hook checks the session and permission before
   the request body is even parsed (401 or 403 otherwise);
2. every ticket command checks the permission again, so a new route cannot accidentally skip it.

The browser uses the same table only to decide what to show. Hiding a button is never the control.

Requesters get a separate projection of their own tickets (`src/utils/requesterView.ts`) that leaves out
internal notes, escalation details and analysts' reasons. A requester's name and role on a new ticket come
from their account, whatever the request body says.

## Transactions

Each workflow action runs in one database transaction. Resolving, for example, writes the resolution fields,
the status change and three history events together; if anything fails before the commit, nothing is
saved. Integration tests inject failures at each step to prove the rollback.

## Optimistic concurrency

Every change carries `basedOn`: the id of the latest history event the user saw. If the ticket's history has
moved on, the server refuses the change with 409 and the user is told what changed; their entries are kept.
A `version` column on `tickets` closes the remaining gap between reading a ticket and writing it, so two
simultaneous changes cannot both succeed.

## Audit history

`activity_events` records every action with its actor (name and role as displayed), the signed-in account
and role that performed it, the time, and before/after values. Notes and escalations are kept in their own
tables. Database triggers make all three append-only, refuse changes to a ticket's intake details or a
documented resolution, and refuse any change to a closed ticket. These protections hold even for code that
bypasses the API.

Every ticket loaded from the database is also re-validated against its own history (`ticketSchema.ts`)
before it is shown or changed, so stored data is treated as untrusted.

## Database schema, migrations and seeding

| Table | Purpose |
| --- | --- |
| `users` | Sign-in accounts: email, display name, role, job title, scrypt password hash, active flag. |
| `sessions` | Server-side sessions: SHA-256 token hash, user, idle and absolute expiry. |
| `analysts` | Support-team directory, linked to the account that signs in as each analyst. |
| `tickets` | Current state of each ticket, its owning requester account (if any), and `version`. Check constraints keep the state consistent (for example, a resolved ticket must have its documentation). |
| `investigation_notes` | Troubleshooting notes, in order. Append-only. |
| `escalations` | Escalation records, in order. Append-only. |
| `activity_events` | The audit history. Append-only. |
| `schema_migrations` | Applied migrations, with checksums. |

Migrations are numbered SQL files in `server/db/migrations/`. Each runs once, in its own transaction, and is
recorded with a SHA-256 checksum. An applied migration must never be edited: the runner refuses to start if a
file's checksum has changed. Add a new migration instead. (`.gitattributes` keeps SQL files LF on every
platform so checksums match across machines.)

`npm run db:setup` creates the database if needed, applies pending migrations, loads the seed data into empty
tables and creates the demo accounts if there are none. On a database that already holds tickets, it adds the
accounts and links them without touching existing ticket data. `npm run db:reset` erases and re-seeds a
**local** database only; it refuses to run in production or against a non-local host, and there is no reset
control in the application.

## Synthetic data

All seed data is synthetic and lives in source control so it can be reviewed:

- `src/data/tickets.ts`: 24 tickets, each written as a sequence of workflow steps. `src/data/buildTicket.ts`
  builds each ticket's history from those steps with the application's own transition rules and event
  builders, so seeded history looks exactly like history the application records;
- `src/data/analysts.ts`: the six-person support team;
- `src/data/demoAccounts.ts`: the demo sign-in accounts on the reserved `resolvedesk.example` domain.

The demo password is never in source control: it is read from `DEMO_USER_PASSWORD` at seeding time and stored
only as a hash. Data-quality tests check that every seeded ticket uses the controlled vocabularies and is internally
consistent (for example, every resolved ticket documents a root cause, corrective action and validation).

## Logging

The server logs requests with pino (through Fastify). Cookie and authorization headers, and the session
cookie the server sets, are redacted. Passwords, session tokens and password hashes are never logged.
