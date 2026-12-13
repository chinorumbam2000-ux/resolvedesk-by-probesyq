# ResolveDesk by ProbeSyQ

**A standalone healthcare application-support and issue-resolution platform**

**[Try the live demo](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)** (no account needed).
Recommended path: **Application Analyst** → **Try a guided incident** → follow the laboratory-result scenario.

Report → Triage → Assign → Investigate → Escalate → Corrective action → Validate → Resolve → Close

ResolveDesk is a working healthcare support platform developed as part of the ProbeSyQ product ecosystem,
currently demonstrated with synthetic healthcare support scenarios.

It gives an application-support team one place to take an issue from report to documented resolution. Staff
report a problem with its clinical and operational impact, and analysts triage, assign and investigate it.
They can escalate it to another team. A ticket is resolved only with a confirmed root cause, the corrective
action and the validation performed, then closed after review. Every step is recorded in an audit history.
Requesters, analysts and administrators sign in with their own accounts, and the server enforces what each
role may do.

| At a glance | |
| --- | --- |
| **Version** | 0.9.0: feature-complete MVP (the full stack is not yet publicly deployed) |
| **Live demo** | [Recruiter demo on GitHub Pages](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/): static, synthetic data, no sign-in |
| **Built with** | React, TypeScript, Vite, Tailwind CSS · Node.js, Fastify · PostgreSQL 17 |
| **Security** | Server-side sessions, scrypt password hashing, role-based access enforced by the API |
| **Data** | Synthetic healthcare support scenarios only; no PHI |
| **Try it locally** | Six commands: see [Getting started](#getting-started) |
| **Documentation** | [Architecture](docs/architecture.md) · [Support workflow](docs/support-workflow.md) · [Security](docs/security.md) · [Development](docs/development.md) · [Recruiter demo](docs/recruiter-demo.md) |

The current release supports issues across:

- **EHR systems:** clinical documentation, orders, registration, results display;
- **LIS environments:** instrument interfaces, result verification and auto-verification rules;
- **clinical applications:** pharmacy, radiology and departmental systems;
- **healthcare interfaces:** HL7 interface and interface-engine incidents (tracked and investigated in
  ResolveDesk; it does not process HL7 messages itself);
- **access and configuration issues:** user access, security roles, build and configuration changes;
- **healthcare IT operations:** devices and peripherals, reporting, and enhancement requests.

> **Current release.** This release runs on synthetic data only: no real patients, staff, hospitals or protected
> health information (PHI). It is a working application, and it also serves as a public demonstration of practical
> EHR, LIS and clinical application-support expertise. It has not been deployed for, or certified for, real
> clinical use (see [Limitations](#limitations)).

## Live Recruiter Demo

**[Open the recruiter demo](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)**: https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/

Choose a role (Application Analyst, Requester or Support Administrator) and explore ResolveDesk with no account.
The guided incident follows a laboratory result that did not reach the EHR, from the first report to validated
closure, and then lets you finish an escalated incident yourself.

- **A static synthetic demo.** It runs entirely in the browser on GitHub Pages, with a fixed synthetic dataset
  and no server, database or sign-in. No real patient information or PHI is used.
- **The same application code.** It uses ResolveDesk's own pages and its shared workflow, intake and permission
  rules; only the ticket service is swapped for an in-memory copy of the seed data.
- **Session-only changes.** What you change (assigning, escalating, resolving, creating tickets) stays in your
  browser tab. It is not saved or shared with anyone else, and refreshing the page or **Reset Demo** restores
  the original data.
- **The full implementation is this repository:** React frontend, Fastify API, PostgreSQL persistence,
  authentication with server-side sessions, role-based access control, transactional workflow actions and
  concurrency protection (see [Architecture](#architecture) and [docs/recruiter-demo.md](docs/recruiter-demo.md)).

**Support Operations Dashboard** (Application Analyst)

![Support Operations Dashboard with ticket metrics and recent tickets](docs/screenshots/02-analyst-dashboard.png)

**Ticket detail: laboratory result not appearing in the EHR**, with the guided-incident walkthrough

![Ticket INC-1001: CBC results not appearing in the EHR, with the guided incident panel](docs/screenshots/04-ticket-detail-ehr-lis.png)

**Investigation, root cause, resolution and validation**

![Investigation notes beside the documented root cause, resolution and validation of INC-1001](docs/screenshots/07-resolution-validation.png)

More screenshots: [docs/screenshots](docs/screenshots/README.md).

## Key capabilities

- **Healthcare-focused intake:** affected application and module, department, scope of impact, a required
  patient-care impact answer, workaround or downtime procedure, and priority.
- **Triage, assignment and prioritization:** assign or reassign with visible analyst workload; priority and
  status changes require a reason.
- **Three role-specific experiences:** requesters, application analysts and support administrators each sign
  in to a view that matches their job.
- **Investigation documentation:** structured, append-only troubleshooting notes.
- **Escalation and return:** escalate to the Interface, Infrastructure, Security, Database or Vendor Support
  team, or a senior analyst, then resume the investigation when they respond.
- **Documented resolution:** root cause, corrective action and the validation performed, all required
  before a ticket can be resolved.
- **Separate resolution and closure:** a resolved ticket is reviewed before it is closed; closed tickets are
  read-only.
- **Audit history:** every action recorded with who did it, in which role, when, and what changed. Append-only,
  enforced by the database.
- **Shared, persistent state:** PostgreSQL is the single source of truth for every user, tab and device.
- **Stale-update protection:** optimistic concurrency stops two analysts silently overwriting each other.
- **Authentication and server-side RBAC:** sign-in with server-side sessions; the API checks every request's
  permissions.
- **PHI-aware safeguards:** no patient fields, a visible warning, and refusal of obvious patient identifiers in
  free text.

## Support workflow

```text
Create
  ↓
Triage
  ↓
Assign
  ↓
Investigate
  ↓
Escalate (if needed)
  ↓
Resume investigation
  ↓
Corrective action
  ↓
Validation
  ↓
Resolve
  ↓
Close
```

> **Validation is required before resolution.** A ticket cannot be marked Resolved until the analyst has
> documented the root cause, the corrective action and how the fix was verified (for example: the interface
> queue cleared, messages were acknowledged, and the result displays correctly in the EHR). In clinical
> systems a change that *should* work is not the same as one that has been shown to work.

**Resolved** and **Closed** are separate steps: the resolution is reviewed, and the fix confirmed in normal use,
before the record is closed. The full model, including every allowed status transition and the escalation
guidance, is in [docs/support-workflow.md](docs/support-workflow.md).

## Roles

**Requester** (for example, a laboratory technologist)
- signs in and creates tickets as themself (name and role come from their account);
- sees only their own tickets, in **My Tickets**;
- follows progress: status in plain language, the assigned analyst, and progress updates.

**Application Analyst**
- works the operational queue and dashboard;
- assigns and reassigns tickets, changes status and priority;
- adds investigation notes, escalates, and resumes investigation;
- resolves with root cause, corrective action and validation, and closes after review.

**Support Administrator**
- everything an analyst can do;
- read-only visibility of user accounts.

Administrators follow the same workflow rules as analysts: they cannot skip states, force-close a ticket, or
edit or delete history. **The API enforces authorization on every request**; the interface only hides what a
role cannot do. A requester who calls an analyst endpoint directly gets 403 and nothing changes.

## Realistic synthetic scenarios

The seed dataset contains 24 tickets across every status, written the way real support tickets read. For
example:

| Ticket | Scenario |
| --- | --- |
| INC-1001 | CBC results not appearing in the EHR: a failed HL7 ORU result message, traced to a provider cross-reference |
| INC-1005 | HL7 laboratory result messages accumulating in the interface queue (escalated to the Infrastructure Team) |
| INC-1003 | Incorrect alkaline phosphatase reference range displayed for pediatric patients |
| INC-1002 | New laboratory employee unable to access LIS result entry |
| INC-1006 | Clinician unable to place a Hemoglobin A1c order from a clinic visit |
| INC-1004 | Duplicate patient record detected after ED registration |
| INC-1022 | Chemistry auto-verification holding all basic metabolic panels |
| INC-1008 | Surgical pathology addendum missing from the chart (escalated to the Interface Team) |
| INC-1011 | Imaging orders not transmitting from the EHR to the radiology system (escalated to Vendor Support) |

ResolveDesk tracks and supports HL7 and interface incidents like these. It does not send, receive or process
HL7 or FHIR messages itself.

## What the current release demonstrates

For healthcare technology roles such as **EHR Analyst, LIS Analyst, Clinical Applications Analyst, Healthcare
IT Analyst, Clinical Informatics Analyst and Interface / Integration Analyst**, the current release shows:

- **Support workflow understanding:** intake, triage, ownership, status discipline, and the separation of
  resolution from closure.
- **Healthcare operational awareness:** departments, downtime workarounds, and how an application issue
  reaches clinicians and patients.
- **Clinical-impact assessment:** patient-care impact and scope drive priority.
- **Troubleshooting and documentation:** evidence-based investigation notes that lead to a confirmed root cause.
- **Escalation judgment:** when an issue belongs to the interface, infrastructure, security, database or vendor
  team, and keeping ownership while they help.
- **Validation discipline:** proving a fix in the affected workflow before calling it resolved.
- **Interoperability awareness:** HL7 result and order flows, acknowledgements, queues and cross-references, as
  they appear in incidents.
- **Access control:** role-appropriate access, least privilege, and an audit trail of who did what.
- **Responsible data handling:** synthetic data, no patient fields, and safeguards against PHI in free text.

It is also a complete, tested full-stack application: shared validation rules on client and server, a
relational schema with database-enforced audit history, transactional changes, optimistic concurrency, and
server-side sessions and RBAC.

## Standalone by design

ResolveDesk runs on its own. It has its own database, accounts, workflow rules and API, and needs no other
ProbeSyQ product or healthcare system to work. Its ticket model is vendor-neutral and is not tied to any one
EHR, LIS or interface engine. ResolveDesk is not connected to, affiliated with, or certified by any EHR or LIS
vendor.

## Role in the ProbeSyQ ecosystem

ResolveDesk may later serve as a common support layer for ProbeSyQ applications, including **Signal by
ProbeSyQ**, **Core by ProbeSyQ**, **Roella by ProbeSyQ** and future ProbeSyQ products. Examples of support
scenarios it could handle:

- Signal data-ingestion or surveillance-processing issues;
- Core LIS configuration, workflow or interface incidents;
- Roella application-access or service issues;
- interoperability and integration incidents that span several products.

This is the product direction, not current functionality. No integration with Signal, Core or Roella exists
today, and ResolveDesk has no code, data or runtime dependency on them. Any future integration is intended to
be optional, so that ResolveDesk remains a complete support application on its own.

## Architecture

```text
React + TypeScript UI
        ↓
Ticket service / HTTP client
        ↓
Fastify API
        ↓
Shared workflow & authorization rules
        ↓
PostgreSQL
```

Every request to the API passes through the same chain:

```text
Authenticated user
        ↓
Server-side session (HttpOnly cookie → hashed token in the database)
        ↓
RBAC permission check
        ↓
Workflow rules → one database transaction
```

- **One source of truth.** PostgreSQL is authoritative. The browser keeps no ticket data and reads from the API
  on every page load.
- **One set of rules.** The workflow rules are pure TypeScript functions shared by the browser (to guide forms)
  and the server (to enforce them on every request).
- **Atomic changes.** Each action is one transaction: saved completely or not at all.
- **Append-only history,** enforced by database triggers.

More in [docs/architecture.md](docs/architecture.md), including the full API reference.

## Synthetic data & privacy

- Every support scenario, requester, analyst, accession and reference number in ResolveDesk is fictional.
  No real patients, staff, hospitals or production systems are represented.
- No real patient information is used, and none is needed: tickets describe system behavior, not patients.
- Intake, notes and every other free-text field are designed for data minimization. There are no patient
  fields, the forms warn against entering PHI, and text containing obvious patient identifiers (MRNs, dates of
  birth, SSN-formatted numbers, labelled patient names) is refused.
- The demo sign-in accounts use the reserved `resolvedesk.example` domain.

The current release is **not** represented as HIPAA compliant, is **not** certified or approved for clinical
production deployment, and is **not** connected to any real EHR or LIS. Do not enter real patient or staff
information.

## Getting started

Requirements: Node.js 22.12 or later, and Docker (for the local PostgreSQL 17 container).

```bash
npm install
cp .env.example .env     # then edit .env: see below
npm run db:up            # PostgreSQL 17 in Docker, on 127.0.0.1:5433
npm run db:setup         # create the database, run migrations, seed synthetic data and demo accounts
npm run dev:api          # API on http://127.0.0.1:3001
npm run dev              # in a second terminal: app on http://localhost:5173
```

Before `db:up`, edit `.env`:

- replace `replace-with-a-local-password` (in `POSTGRES_PASSWORD`, `DATABASE_URL` and `TEST_DATABASE_URL`) with a
  local database password of your choice;
- set `DEMO_USER_PASSWORD` (12+ characters). Every demo account gets this password when the database is
  seeded; it is hashed before it is stored and is never committed.

The database listens on port **5433** (not the PostgreSQL default 5432) to avoid clashing with a local
installation; change `POSTGRES_PORT` and both database URLs to use another port. Every setting is described in
[docs/development.md](docs/development.md).

### Demo accounts

Open http://localhost:5173 and sign in with any of these fictional accounts, using your `DEMO_USER_PASSWORD`:

| Email | Name | Role |
| --- | --- | --- |
| `tadiwa.chimukoko@resolvedesk.example` | Tadiwa Chimukoko, Senior Application Analyst | Application Analyst |
| `rutendo.moyo@resolvedesk.example` (and the other analysts, `firstname.lastname@…`) | The six support-team analysts | Application Analyst |
| `admin@resolvedesk.example` | Nyasha Sibanda, Support Administrator | Support Administrator |
| `tatenda.mhlanga@resolvedesk.example` | Tatenda Mhlanga, Laboratory Technologist | Requester |
| `susan.garande@resolvedesk.example` | Susan Garande, Laboratory Client Services Representative (reported INC-1021) | Requester |

### Useful commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` / `npm run lint` | Type-check / lint |
| `npm test` / `npm run test:db` | Unit tests / database integration tests |
| `npm run build` then `npm start` | Production build, served by the API on one origin (http://127.0.0.1:3001) |
| `npm run db:migrate` / `npm run db:seed` | Apply migrations / seed an empty database |
| `npm run db:reset` | **Development only:** erase and re-seed a local database |
| `npm run db:down` | Stop the database container (data is kept) |
| `npm run dev:demo` / `npm run build:demo` | Run / build the static recruiter demo (no database needed) |

## Database

- **PostgreSQL 17**, run locally with **Docker Compose** (`compose.yaml`, bound to `127.0.0.1`).
- **Numbered SQL migrations** in `server/db/migrations/`, each applied once in its own transaction and recorded
  with a **checksum**; an edited migration is refused.
- **Seeding** loads the synthetic dataset into empty tables and creates the demo accounts. Running it again
  leaves existing data in place.
- **`npm run db:reset`** erases and re-seeds a local database for development. It refuses to run in production
  or against a remote host, and there is no reset control in the application.
- **Concurrency control:** each ticket carries a `version`, and each change names the latest history entry it
  was based on; stale changes are refused.

Schema details: [docs/architecture.md](docs/architecture.md#database-schema-migrations-and-seeding).

## Testing

| Layer | What it covers |
| --- | --- |
| **Unit** (Vitest) | Workflow rules and every status transition, intake validation and the PHI safeguard, stored-record checks, dashboard metrics, queue filtering, the HTTP client, route loaders, permissions and the requester view |
| **Database integration** (Vitest + a real PostgreSQL test database) | Every workflow through the HTTP API; migrations and checksums; schema constraints and append-only triggers; seed fidelity; rollback when a change fails before commit |
| **Authentication & authorization** | Password hashing, sign-in and sign-out, cookie attributes, idle and absolute expiry, rate limiting; every route for every role; requester ownership; refused requests leave the database unchanged; credentials never appear in responses or logs |
| **Concurrency & stale writes** | Simultaneous changes (exactly one wins); the read-versus-write race; stale forms refused with 409 |

```bash
npm test          # unit tests
npm run test:db   # integration tests (uses TEST_DATABASE_URL; the database name must end in _test)
```

The integration tests never touch the development database. At version 0.9.0: 739 unit tests and 172
database integration tests, all passing.

Each release was also checked in a real browser (Microsoft Edge, driven by Playwright) against an isolated
database: every role's workflow, direct API calls by a requester, multiple sessions, conflicting changes,
session expiry with a form open, sign-out and the Back button, outage and loading states, persistence across
restarts, and responsive and accessibility checks at 1440, 1280, 1024, 820 and 390 px. Those browser suites
are not yet part of this repository.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Lucide icons |
| Backend | Node.js, TypeScript, Fastify, `pg` |
| Database | PostgreSQL 17; Docker Compose for local development |
| Authentication & security | Server-side sessions, HttpOnly + SameSite cookies, scrypt password hashing (Node `crypto`), server-side RBAC, origin/CSRF checks, sign-in rate limiting, security headers and CSP, log redaction |
| Testing & quality | Vitest, PostgreSQL integration tests, oxlint, TypeScript strict mode |

## Repository structure

```text
src/                React app and code shared with the server
  auth/             Roles and permissions, browser session handling
  components/       UI components (layout, tickets, ticket detail, actions, forms)
  pages/            One component per route
  routes/           Router, loaders and actions
  services/         HTTP client for the API, and the API contract
  demo/             Static recruiter demo: in-memory synthetic store, role selector, demo banner
  utils/            Shared rules: intake, workflow, stored-record checks, metrics, queue
  types/ data/      Domain model and vocabularies; synthetic seed data
server/             API server
  auth/             Password hashing, sessions, sign-in rate limit
  db/               Connection pool, migrations, repositories, seed and database CLI
  test/             Database integration tests
docs/               Architecture, support workflow, security, development, recruiter demo, screenshots
.github/workflows/  GitHub Pages deployment of the recruiter demo
compose.yaml        Local PostgreSQL
```

## Documentation

- [Architecture](docs/architecture.md): components, API reference, sessions, RBAC, transactions, schema.
- [Support workflow](docs/support-workflow.md): the healthcare support model and why its rules exist.
- [Security](docs/security.md): implemented controls and known limitations.
- [Development](docs/development.md): setup, environment variables, commands, deployment notes.
- [Recruiter demo](docs/recruiter-demo.md): the static GitHub Pages build, its routing and its limits.
- [Screenshots](docs/screenshots/README.md): screenshots captured from the recruiter demo.
- [Portfolio content](docs/portfolio-content.md): recruiter-facing summary, demo path and project descriptions.

## Limitations

- **Identity:** no enterprise single sign-on, no multi-factor authentication, no Active Directory or other
  identity-provider integration, no password reset, and no account management; accounts come from the seed.
- **Integration:** no live EHR or LIS connection and no HL7 or FHIR message ingestion; no connection to other
  ProbeSyQ products yet.
- **Data:** synthetic data only; no production PHI.
- **Scope:** no email or notification infrastructure, enterprise SLA tracking, attachments, reporting module or
  knowledge base.
- **Deployment:** the full-stack application is not yet deployed publicly (the public recruiter demo is a
  static, synthetic build), and it is not deployed, certified or approved for real clinical use.
  ResolveDesk does not provide the operational controls a production clinical system needs (enterprise
  identity, audit review, backup and recovery, monitoring, incident response). See the
  [deployment notes](docs/development.md#deployment-notes).
- **Behavior:** other open sessions do not update live (another analyst's change appears on the next page
  load, and a conflicting submission is refused with an explanation); the sign-in rate limit is per server
  process; incident numbers come from a database sequence, so a failed creation can leave a gap.

## Ownership

ResolveDesk is a ProbeSyQ product. No open-source license has been granted for this repository.
