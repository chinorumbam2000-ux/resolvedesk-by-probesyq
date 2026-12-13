# Security

This document describes the security controls ResolveDesk implements and the limits of those controls. It
makes no claim of compliance with HIPAA, SOC 2, HITRUST or any other framework, and the application has not
been assessed or certified for production clinical use. The current release holds synthetic data only.

## Identity and passwords

- **Hashing:** passwords are hashed with scrypt from Node's built-in `crypto` module (N = 2¹⁵, r = 8, p = 3,
  a random 16-byte salt per password, a 32-byte key). The parameters are stored with each hash so they can be
  raised later. When a hash is read back, its parameters are bounds-checked, so a corrupted record cannot
  make verification hang or exhaust memory.
- **Comparison** uses `crypto.timingSafeEqual`.
- **Unknown accounts** are verified against a dummy hash, so a missing account takes as long as a wrong
  password, and both get the same message ("The email or password is incorrect.").
- **Password policy:** 12 to 256 characters.
- **Never exposed:** plaintext passwords are not stored or logged. Hashes are never returned by the API; the
  read-only user list omits them.
- **Demo credentials:** the demo accounts' password is set locally in `DEMO_USER_PASSWORD` (a git-ignored
  `.env`) and is hashed when the accounts are seeded. No password is in source control.

## Sessions

- **Server-side.** Signing in creates a random 256-bit token. The database stores only its SHA-256 hash, so a
  copy of the `sessions` table cannot be used to sign in.
- **Cookie only.** The token travels only in a cookie: `HttpOnly; SameSite=Strict; Path=/`. In production
  (or with `COOKIE_SECURE=true`) it is also `Secure` and uses the `__Host-` prefix, which binds it to one
  host over HTTPS. Scripts cannot read it, and nothing about the session is kept in `localStorage` or
  `sessionStorage`.
- **Expiry.** A session ends after `SESSION_IDLE_MINUTES` without use (default 30) and at the latest
  `SESSION_MAX_HOURS` after sign-in (default 12). The idle window is extended on each request, in the same
  query that validates the session.
- **No session fixation.** Every sign-in ends any session the browser already had and issues a new token.
- **Sign-out** deletes the session on the server. Pages are served with `Cache-Control: no-store`, and a page
  restored from the browser's back/forward cache reloads, so Back after signing out does not show data.
- **Mid-task expiry.** If a session ends while a form is open, the user is asked to sign in again in a dialog;
  what they typed is kept and nothing was saved in the meantime.

## Authorization

- Roles (Requester, Application Analyst, Support Administrator) and their permissions are defined once, in
  `src/auth/permissions.ts`:

  | Permission | Requester | Application Analyst | Support Administrator |
  | --- | :---: | :---: | :---: |
  | Create a ticket (as themself) | ✓ | ✓ | ✓ |
  | Create a ticket for someone else | | ✓ | ✓ |
  | View their own tickets (requester view) | ✓ | | |
  | View every ticket and the queue | | ✓ | ✓ |
  | Assign, change status or priority, add notes, escalate, resume, resolve, close | | ✓ | ✓ |
  | View user accounts (read-only) | | | ✓ |

- Every API route declares the permission it needs. A request hook checks the session and permission
  **before the request body is parsed**: 401 without a valid session, 403 without the permission.
- Every ticket command checks the permission again, so a new route cannot skip the check. Both checks take
  the permission from the one table of analyst actions (`TICKET_ACTIONS` in `src/utils/ticketAction.ts`).
- Requesters can read only their own tickets, through a separate endpoint that returns a reduced view
  (no internal notes, escalation details or analysts' reasons). Asking for someone else's ticket returns 403.
- A requester's identity on a new ticket comes from their account, not from the request.
- Administrators follow the same workflow rules as analysts: they cannot skip states, force-close tickets,
  edit or delete history, or change accounts.
- The browser hides actions a role cannot perform, but that is a convenience. The API is the control, and the
  tests call it directly to prove it.

## Cross-site request protection

- `SameSite=Strict` session cookie.
- Request bodies must be JSON (`application/json`); other content types are refused (415), which rules out
  plain HTML form posts.
- Requests that change data are refused (403) if their `Origin` is not this site or an origin explicitly
  listed in `CORS_ORIGINS`, or if the browser marks them `Sec-Fetch-Site: cross-site` or `same-site`.
- CORS is off by default; `CORS_ORIGINS` must list bare origins.

## Input handling

- **Size limit:** request bodies are limited to 32 KB (413 above that). Request bodies are checked against JSON
  schemas (for example, at most 30 fields of at most 5,000 characters each, and an exact shape for sign-in).
- **Business validation:** every change is validated by the shared workflow rules on the server, against the
  ticket as stored, never as the browser describes it.
- **SQL:** every query is parameterized.
- **Stored data is untrusted:** every ticket read from the database is re-validated against its own history
  before it is shown or changed. An inconsistent record is withheld with a safe message.
- **Data minimization:** there are no patient fields. Free text containing obvious patient identifiers
  (labelled MRNs or dates of birth, SSN-formatted numbers, a labelled patient name) is refused. This is a
  safeguard, not a complete PHI detector.

## Brute-force baseline

Failed sign-ins are counted per (address, email) and per address. After 5 failures for one email from one
address, or 20 from one address, within 15 minutes, sign-in answers 429 with `Retry-After`, even for the
correct password, until the window passes. A successful sign-in clears that account's counter. The counters
are capped in size so a flood of addresses cannot exhaust memory.

## Response headers

| Header | Value |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cache-Control` | `no-store` on API responses and the app page; long-lived caching only for fingerprinted static assets |

## Errors and logging

- Error responses are JSON with a code and a plain message. They never contain stack traces, SQL or internal
  details; unexpected failures return a generic 500 and are logged on the server.
- Logs are structured (pino). The `Cookie` and `Authorization` request headers and the `Set-Cookie` response
  header are redacted. Sign-in events are logged by account id only; emails, passwords, session tokens and
  password hashes are never logged.

## Integrity

- **Audit history:** every change is recorded with the person, role and signed-in account that made it.
  Database triggers make history, notes and escalations append-only, protect intake details and documented
  resolutions from rewriting, and make closed tickets read-only, even for code that bypasses the API.
- **Concurrency:** stale changes are refused (409) and a row version prevents lost updates, so two users
  cannot silently overwrite each other.
- **Transactions:** each change is saved completely or not at all.

## Local development safeguards

- `.env` (database password, demo password) is git-ignored; `.env.example` holds placeholders only.
- The development database container is bound to `127.0.0.1`.
- `npm run db:reset` refuses to run with `NODE_ENV=production` or against a non-local database, and there is
  no reset control in the application. (The recruiter demo's Reset Demo only restores the visitor's in-browser
  copy of the synthetic data; see below.)
- Integration tests run only against a database whose name ends in `_test`.

## Static recruiter demo

The public demo on GitHub Pages ([recruiter-demo.md](recruiter-demo.md)) is a static build with no server,
database, accounts or passwords. It contains the synthetic seed data and nothing else: the demo build does not
read `.env`, and the deployment workflow fails if the bundle contains database or password configuration.
Choosing a role is not authentication. The demo applies the shared permission table so each role sees what it
would see in the full application, but that protects nothing: everything in the bundle is public synthetic
data. The access controls described above are those of the full application.

## Known limitations

- No multi-factor authentication, single sign-on, directory (Active Directory or other identity provider)
  integration, password reset, self-service password change or account management. Accounts come only from
  the seed.
- Sessions cannot be listed or revoked from the UI; signing out ends only the current session. An account can
  be deactivated only with a database change (`users.active = false`), which blocks its sign-in and its
  existing sessions immediately.
- The sign-in rate limit is in memory: per server process, reset on restart. It uses the connecting address,
  so behind a reverse proxy it needs the proxy's client address passed through (see
  [development.md](development.md#deployment-notes)); a multi-instance deployment would need a shared store.
- The application does not set `Strict-Transport-Security`; HTTPS and HSTS are expected to be provided by the
  hosting platform or reverse proxy.
- Encryption at rest, backups, monitoring, alerting, audit review and incident response depend on the hosting
  environment and are not provided by the application.
- The patient-identifier check catches common patterns only.
