# Recruiter demo (GitHub Pages)

The public recruiter demo is a **separate static build** of the ResolveDesk frontend, published to GitHub Pages
at no cost. It lets anyone explore the application without an account, a server or a database. It is not the
full application: the complete implementation (Fastify API, PostgreSQL, authentication, server-side sessions,
role-based access control, transactional workflow actions and concurrency protection) is the rest of this
repository and is unchanged by the demo.

**URL:** https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/

## What it is

| | Full application | Recruiter demo |
| --- | --- | --- |
| Build | `npm run build` | `npm run build:demo` (Vite mode `demo`, output `dist-demo/`) |
| Ticket service | HTTP client for the ResolveDesk API | In-memory synthetic demo store (`src/demo/demoTicketService.ts`) |
| Data | PostgreSQL, shared by every user | A copy of the synthetic seed data in the visitor's browser tab |
| Sign-in | Email and password, server-side session | None: the visitor chooses a role |
| Changes | Saved in one database transaction each | Kept in the page's memory; reset on refresh or with Reset Demo |
| Routing | Browser history (`/tickets/INC-1001`) | URL hash (`/resolvedesk-by-probesyq/#/tickets/INC-1001`) |
| Hosting | Not yet deployed (see [development.md](development.md#deployment-notes)) | GitHub Pages, deployed by GitHub Actions |
| Secrets | `.env` (database and demo passwords) | None |

## How the demo is separated

The demo swaps the ticket service, not the pages. Every page, loader, action and dialog is the same code the
full application uses; they talk to `ticketService`, which in the demo build is backed by the synthetic demo
store instead of the API:

```text
 Full application:  pages → route loaders/actions → ticketService → HTTP → Fastify API → PostgreSQL
 Recruiter demo:    pages → route loaders/actions → ticketService → synthetic demo store (browser memory)
```

The demo store implements the same interface as the HTTP service and shares the server's domain behaviour
(`src/utils/ticketAction.ts`); only persistence differs:

- every operation checks the persona's role with the shared permission table (`src/auth/permissions.ts`), so a
  requester sees only their own tickets and only the administrator sees Users;
- every analyst action comes from the same action table (`TICKET_ACTIONS`) and runs through
  `applyTicketAction`, the same function the API runs inside its database transaction: the shared workflow rule decides, a form based on an older state of
  the ticket is refused, and the result must be a valid later state of the same ticket;
- new tickets are prepared and validated by the same `prepareTicketSubmission`, so a requester always
  submits as themself;
- errors are the same typed errors the HTTP service raises, so pages handle them identically.

The demo-specific code lives in `src/demo/`. Only a handful of modules check which build is running
(`IS_DEMO` in `src/config/runtime.ts`): the ticket service (which store to use), the router (hash routing and
the role selector as the entry page), the application shell (the demo banner in place of the footer notice),
the top bar (Switch role instead of Sign out), and the entry path. Vite replaces the build mode at build time, so the
full application's bundle contains none of the demo code or seed data, and the demo bundle contains no API
client.

## What visitors see

The entry page explains the demo once: what it is, that it uses synthetic data only and needs no account,
and where the full-stack source is. Inside the application, every page carries a compact banner, **Recruiter
Demo · Synthetic Data**, with **Reset Demo** and **View Source**; **Switch role** is in the top bar. The
explanation is not repeated on each page.

## Personas

The role selector offers three personas from the synthetic seed accounts (`src/data/demoAccounts.ts`):

| Role | Persona | Sees |
| --- | --- | --- |
| Application Analyst | Tadiwa Chimukoko, Senior Application Analyst | Dashboard, queue, every ticket and all analyst actions |
| Requester | Susan Garande, Laboratory Client Services Representative | My Tickets (INC-1021) and Create Ticket |
| Support Administrator | Nyasha Sibanda | Everything an analyst sees, plus the read-only Users page |

The chosen role is kept in `sessionStorage` (this tab only), so a refresh or a deep link keeps it. Switch role
returns to the role selector without reloading, so a ticket a requester just submitted is visible to the
analyst in the same session.

## Guided incident

"Try a guided incident" walks three seeded tickets in order (`src/demo/guidedIncident.ts`):

1. **INC-1001**: CBC results not appearing in the EHR. The result is confirmed final in the LIS, the outbound
   HL7 ORU result message is found failed in the interface queue, the provider cross-reference is corrected,
   delivery is validated, and the ticket is resolved and closed.
2. **INC-1005**: a result-delivery outage escalated to the Infrastructure Team, then resumed, validated and
   resolved.
3. **INC-1008**: a pathology report ticket escalated to the Interface Team. The visitor finishes it: resume the
   investigation, add a note, resolve it with root cause and validation, and close it.

Other incidents worth opening from the queue:

- **INC-1015**: hematology analyzer results held in the middleware after an update, with downtime results
  reconciled before the backlog was released.
- **INC-1003**: a reference-range fix whose corrected results stopped at the interface engine.
- **INC-1020**: critical results not raising EHR alerts after an LIS upgrade changed its abnormal flags.
- **INC-1009**: a unit change that mixed values in EHR trends and a quality report (UCUM and LOINC).
- **INC-1018**: a turnaround-time delay traced stage by stage to an order priority mapping.

ResolveDesk records the support work. It does not process HL7 messages or connect to an LIS, EHR or interface
engine; those systems in the scenarios are fictional. The demo has 24 incidents: about 60% involve
laboratory systems and the rest cover pharmacy, radiology, registration, documentation and access.

## Routing and base path

GitHub Pages serves a project site from `/<repository>/` and has no server-side fallback for application
routes. The demo therefore:

- builds with `base: '/resolvedesk-by-probesyq/'` (in `vite.config.ts`, demo mode only), so assets load from the
  project path;
- uses React Router's hash router (`createHashRouter`), so every route is part of the URL hash and a refresh or
  a shared deep link always loads `index.html` first;
- adds a `404.html` that turns a path-style link (`/resolvedesk-by-probesyq/tickets/INC-1001`) into its hash
  form.

The full application keeps ordinary browser-history routing; hash routing is used only in the demo build.

## Build, preview and deploy

```bash
npm run dev:demo       # the demo with hot reload (no API or database needed)
npm run build:demo     # type-check and build to dist-demo/
npm run preview:demo   # serve dist-demo/ at http://localhost:4173/resolvedesk-by-probesyq/
```

`.github/workflows/pages.yml` deploys on every push to `main` (and on demand): checkout, `npm ci`, type-check,
lint, unit tests, `npm run build:demo`, a check that the bundle contains no server configuration, then the
official `actions/upload-pages-artifact` and `actions/deploy-pages`. The repository's Pages source is set to
**GitHub Actions**. The workflow uses no secrets and no environment variables, and there is nothing to pay
for: GitHub Pages hosting and Actions minutes are free for a public repository.

## Limitations

- Changes are not shared and not persistent: each visitor's tab has its own copy of the data, and a refresh
  restores the original synthetic dataset.
- There is no sign-in, session expiry or multi-user concurrency to see in the demo; those are implemented and
  tested in the full application.
- The demo shows the same synthetic data as a fresh local installation. No real patient information or
  protected health information (PHI) is used.
