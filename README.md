# ResolveDesk by ProbeSyQ

A standalone healthcare application-support and issue-resolution platform developed as part of the ProbeSyQ
ecosystem.

**[Live Demo](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)** (no account needed) ·
**[View Source](https://github.com/chinorumbam2000-ux/resolvedesk-by-probesyq)**

Recommended path: **Application Analyst** → **Try a guided incident** → work a laboratory incident from the
first evidence to the department's restored workflow.

## Overview

ResolveDesk gives an application-support team one place to take an EHR, LIS or clinical-systems issue from
report to documented resolution. Staff report a problem with its clinical and operational impact; analysts
triage, assign and investigate it, escalate it to another team when needed, and resolve it only with a
confirmed root cause, the corrective action and the validation performed. Every step is recorded in an
append-only audit history, and the server enforces what each role may do.

The public demo is a static build that runs in the browser on a fixed synthetic dataset. The full-stack
application (React, Fastify, PostgreSQL) is this repository; see [docs/recruiter-demo.md](docs/recruiter-demo.md).

![Support Operations Dashboard with ticket metrics and recent tickets](docs/screenshots/02-analyst-dashboard.png)

## At a Glance

| | |
| --- | --- |
| **Version** | 0.9.0: feature-complete MVP (the full stack is not yet publicly deployed) |
| **Built with** | React, TypeScript, Vite, Tailwind CSS · Node.js, Fastify · PostgreSQL 17 |
| **Security** | Server-side sessions, scrypt password hashing, role-based access enforced by the API |
| **Data** | Synthetic healthcare support scenarios only; no PHI |
| **Try it locally** | See [Getting Started](#getting-started) |

## Key Capabilities

- **Healthcare-focused intake:** affected application and module, department, scope of impact, a required
  patient-care impact answer, workaround or downtime procedure, and priority.
- **Triage and assignment:** assign or reassign with visible analyst workload; priority and status changes
  require a reason.
- **Investigation and escalation:** append-only troubleshooting notes; escalate to the Interface,
  Infrastructure, Security, Database or Vendor Support team, or a senior analyst, and resume when they respond.
- **Documented, validated resolution:** root cause, corrective action and validation are all required before
  a ticket is resolved; a resolved ticket is reviewed before it is closed, and closed tickets are read-only.
- **Three roles:** requesters submit and follow their own tickets; application analysts work the queue;
  support administrators do the same plus read-only user visibility.
- **Integrity:** an append-only audit history enforced by the database, one transaction per change, and
  stale-update protection so two analysts cannot silently overwrite each other.
- **PHI-aware safeguards:** no patient fields, a visible warning, and refusal of obvious patient identifiers in
  free text.

The seed dataset holds 24 synthetic tickets across every status. About 60% involve laboratory systems (orders,
specimens, analyzers, the LIS, result interfaces and result display); the rest cover pharmacy, radiology,
registration, health information management, documentation and access. For example:

| Ticket | Scenario |
| --- | --- |
| INC-1001 | CBC results not appearing in the EHR: a failed HL7 ORU result message, traced to a provider cross-reference |
| INC-1015 | Hematology analyzer results stopped between the middleware and the LIS after a middleware update; downtime results reconciled before the queue was released |
| INC-1003 | Pediatric reference-range error fixed in the LIS, but the corrected results were held at the interface engine until a route filter was fixed |
| INC-1020 | Critical results not raising EHR alerts after an LIS upgrade changed the abnormal flags it sends (the laboratory's phone notification continued) |
| INC-1009 | A chemistry unit change (mg/dL to mg/L) on a reused result code: mixed EHR trend lines and an overstated quality report |
| INC-1018 | ED troponin turnaround split stage by stage, tracing the delay to an order priority that the interface mapped to Routine |
| INC-1011 | Radiology orders not reaching the radiology system after a vendor upgrade (escalated to Vendor Support) |

ResolveDesk tracks and supports HL7 and interface incidents like these. It is not an interface engine and does
not send, receive or process HL7 or FHIR messages itself.

Together these show the day-to-day practice of EHR, LIS and clinical applications support: clinical-impact
triage, evidence-based investigation, escalation judgment, validation before resolution, least-privilege
access and responsible data handling. A recruiter-facing summary is in
[docs/portfolio-content.md](docs/portfolio-content.md).

## Support Workflow

Report → Triage → Assign → Investigate → Escalate if needed → Corrective Action → Validate → Resolve → Close

**Validation is required before resolution.** A ticket cannot be marked Resolved until the analyst has
documented the root cause, the corrective action and how the fix was verified; Resolved and Closed are
separate steps. The rules, status transitions and escalation guidance are in
[docs/support-workflow.md](docs/support-workflow.md).

![Investigation notes beside the documented root cause, resolution and validation of INC-1001](docs/screenshots/07-resolution-validation.png)

## Architecture

```text
React + TypeScript UI  →  ticket service (HTTP client)  →  Fastify API  →  PostgreSQL
                                                              │
                              shared workflow, intake and permission rules (src/utils, src/auth)
```

- **One source of truth.** PostgreSQL is authoritative; the browser keeps no ticket data.
- **One set of rules.** Workflow, intake and permission rules are pure TypeScript shared by the browser (to
  guide forms) and the server (to enforce them on every request). The recruiter demo shares the same domain
  behaviour; only persistence differs.
- **Atomic, append-only changes.** Each action is one transaction, and history is append-only, enforced by
  database triggers.

**Security controls,** in summary: server-side sessions in HttpOnly cookies, hashed passwords, role-based
access checked on every API route and again in every command, cross-site request protection and sign-in rate
limiting. Details and known limitations are in [docs/security.md](docs/security.md); components, API and data
flow in [docs/architecture.md](docs/architecture.md).

## Product Positioning

### Standalone by Design

ResolveDesk runs on its own, with its own database, accounts, workflow rules and API, and needs no other
ProbeSyQ product or healthcare system to work. Its ticket model is vendor-neutral and not tied to any one EHR,
LIS or interface engine. ResolveDesk is not connected to, affiliated with, or certified by any EHR or LIS
vendor.

### Future ProbeSyQ Ecosystem Role

ResolveDesk may later serve as a common support layer for ProbeSyQ applications such as **Signal by ProbeSyQ**,
**Core by ProbeSyQ** and **Roella by ProbeSyQ**. This is product direction, not current functionality: no
integration with Signal, Core or Roella exists today, and ResolveDesk has no code, data or runtime dependency
on them. Any future integration is intended to be optional.

## Synthetic Data & Privacy

- Every support scenario, requester, analyst, accession and reference number is fictional. No real patients,
  staff, hospitals or production systems are represented, and no PHI is used.
- Tickets describe system behavior, not patients: there are no patient fields, and free text containing
  obvious patient identifiers is refused.
- Demo sign-in accounts use the reserved `resolvedesk.example` domain.

The current release is **not** represented as HIPAA compliant, is **not** certified or approved for clinical
production deployment, and is **not** connected to any real EHR or LIS. Do not enter real patient or staff
information.

## Getting Started

Requirements: Node.js 22.12 or later, and Docker (for the local PostgreSQL 17 container).

```bash
npm install
cp .env.example .env     # set a local database password and DEMO_USER_PASSWORD (12+ characters)
npm run db:up            # PostgreSQL 17 in Docker, on 127.0.0.1:5433
npm run db:setup         # migrations, synthetic seed data and demo accounts
npm run dev:api          # API on http://127.0.0.1:3001
npm run dev              # in a second terminal: app on http://localhost:5173
```

Sign in with any demo account using your `DEMO_USER_PASSWORD`:

| Email | Name | Role |
| --- | --- | --- |
| `tadiwa.chimukoko@resolvedesk.example` | Tadiwa Chimukoko, Senior Application Analyst | Application Analyst |
| `rutendo.moyo@resolvedesk.example` (and the other analysts, `firstname.lastname@…`) | The six support-team analysts | Application Analyst |
| `admin@resolvedesk.example` | Nyasha Sibanda, Support Administrator | Support Administrator |
| `tatenda.mhlanga@resolvedesk.example` | Tatenda Mhlanga, Laboratory Technologist | Requester |
| `susan.garande@resolvedesk.example` | Susan Garande, Laboratory Client Services Representative (reported INC-1021) | Requester |

Environment variables, database commands, migrations, the static demo build and deployment notes are in
[docs/development.md](docs/development.md).

## Testing

```bash
npm run typecheck && npm run lint
npm test          # unit tests
npm run test:db   # database integration tests (TEST_DATABASE_URL; the database name must end in _test)
```

| Layer | What it covers |
| --- | --- |
| **Unit** (Vitest) | Workflow rules and every status transition, intake validation and the PHI safeguard, stored-record checks, metrics, queue filtering, the HTTP client, route loaders, permissions, the requester view and the recruiter demo store |
| **Database integration** (Vitest + PostgreSQL) | Every workflow through the HTTP API; migrations and checksums; schema constraints and append-only triggers; seed fidelity; rollback on failure |
| **Authentication & authorization** | Sign-in, sessions and expiry, cookie attributes, rate limiting; every route for every role; requester ownership; refused requests leave the database unchanged |
| **Concurrency** | Simultaneous changes (exactly one wins) and stale forms refused with 409 |

At version 0.9.0: 775 unit tests and 172 database integration tests, all passing. Releases are also checked in
a real browser (Microsoft Edge, driven by Playwright) against an isolated database; those browser suites are
not yet part of this repository.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, Lucide icons |
| Backend | Node.js, TypeScript, Fastify, `pg` |
| Database | PostgreSQL 17; Docker Compose for local development |
| Security | Server-side sessions, scrypt (Node `crypto`), server-side RBAC, origin/CSRF checks, rate limiting, CSP |
| Testing & quality | Vitest, PostgreSQL integration tests, oxlint, TypeScript strict mode |

## Repository Structure

```text
src/                React app and code shared with the server
  auth/             Roles and permissions, browser session handling
  components/       UI components (layout, tickets, ticket detail, actions, forms)
  pages/            One component per route
  routes/           Router, loaders and actions
  services/         HTTP client for the API, and the API contract
  demo/             Static recruiter demo: in-memory synthetic store, role selector, demo banner, guided incidents
  utils/            Shared domain rules: intake, workflow, ticket actions, stored-record checks, metrics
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

- [Architecture](docs/architecture.md): components, boundaries, API and data flow, transactions, concurrency, schema.
- [Security](docs/security.md): authentication, sessions, RBAC, controls and known limitations.
- [Support workflow](docs/support-workflow.md): the lifecycle and the rules behind it.
- [Recruiter demo](docs/recruiter-demo.md): the static GitHub Pages build and how it behaves.
- [Development](docs/development.md): setup, scripts, database, migrations and deployment notes.
- [Screenshots](docs/screenshots/README.md) · [Portfolio content](docs/portfolio-content.md)

## Limitations

- **Identity:** no single sign-on, multi-factor authentication, directory integration, password reset or
  account management; accounts come from the seed.
- **Integration:** no live EHR or LIS connection, no HL7 or FHIR message ingestion, and no connection to other
  ProbeSyQ products.
- **Scope:** no notifications, SLA tracking, attachments, reporting module or knowledge base.
- **Deployment:** the full-stack application is not yet deployed publicly, and it is not deployed, certified or
  approved for real clinical use; production operational controls (enterprise identity, backup, monitoring,
  incident response) are not provided. See the [deployment notes](docs/development.md#deployment-notes).
- **Behavior:** other open sessions do not update live (a conflicting submission is refused with an
  explanation); the sign-in rate limit is per server process; a failed creation can leave a gap in incident
  numbers.

## Ownership

ResolveDesk is a ProbeSyQ product. No open-source license has been granted for this repository.
