# Architecture

A high-level view of ResolveDesk by ProbeSyQ. The full application and the public workspace are two builds of one
product.

## Full application

```text
React + TypeScript interface  →  Fastify API  →  PostgreSQL
                                     │
              shared workflow, intake and permission rules
```

- **The server decides.** Every request passes a session check, a role check and the workflow rule before anything changes.
  The interface applies the same rules only to help the user sooner.
- **One set of rules.** The workflow is defined once and shared by the interface, the server and the public workspace.
- **One transaction per change.** An action that writes several records either completes or leaves nothing behind.
- **Conflicting changes are refused.** If a ticket has moved on since a form was opened, the user is told and nothing is
  overwritten.
- **Append-only history.** Notes, escalations, recovery reports, failed attempts and the audit history cannot be edited or
  deleted. The database enforces this, not only the application.
- **Three roles:** Requester, Application Analyst and Support Administrator. Requesters see only their own tickets.

The full application runs locally and is not publicly deployed.

## Public workspace

```text
The same React + TypeScript interface  →  synthetic data in the browser's memory
```

The workspace is a static site. It has no server, database, account or password, and it sends nothing anywhere. It
applies the same workflow and permission rules, but they are not a security boundary there, because everything runs on
the visitor's own computer. See [Public workspace](public-workspace.md).

| | Public workspace | Full application |
| --- | --- | --- |
| Purpose | Explore the product without an account | Shared, persistent use by a support team |
| Data | 24 synthetic incidents, reset on refresh | Stored in PostgreSQL; synthetic seed data |
| Sign-in | None; a visitor chooses a role | Email and password, with sessions held on the server |
| Several users at once | No | Yes |
| Incident simulations | Six | Not included |

## Technology

| Area | Used |
| --- | --- |
| Interface | React 19, TypeScript, React Router, Tailwind CSS, Vite |
| Server | Node.js, Fastify |
| Database | PostgreSQL 17 |
| Checks | Vitest, Playwright, axe |
| Hosting of the public workspace | GitHub Pages |

## How a version is published

The workspace is built and checked from the private source, and only an approved list of files is copied here.
`SHA256SUMS` lists every file with its fingerprint. The deployment stops if a file is missing, changed or not on that list. The
fingerprints detect a damaged or incomplete release; they are not a digital signature.
