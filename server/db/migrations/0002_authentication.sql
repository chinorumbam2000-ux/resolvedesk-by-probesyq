-- ResolveDesk by ProbeSyQ: authentication and role-based access (Stage 9).
--
-- Adds user accounts, server-side sessions, the link between an account and
-- its support-team profile, ticket ownership for requesters, and the
-- authenticated account behind each new audit record. Existing data is kept:
-- every new column is nullable, so Stage 8 tickets and history are unchanged.
--
-- Credentials: only scrypt password hashes (with a unique salt each) are
-- stored, never passwords; sessions store a SHA-256 hash of the session
-- token, never the token itself. All accounts are synthetic demo accounts.

CREATE DOMAIN user_role AS text
  CHECK (VALUE IN ('requester', 'analyst', 'admin'));

-- ---------------------------------------------------------------------------
-- User accounts (kept separate from ticket content)
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id            text PRIMARY KEY CHECK (id ~ '^USR-[0-9]{3,6}$'),
  -- Sign-in name; always stored trimmed and lowercase.
  email         text NOT NULL UNIQUE
                CHECK (email = lower(btrim(email)) AND length(email) <= 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  display_name  text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 2 AND 100),
  role          user_role NOT NULL,
  job_title     text NOT NULL CHECK (length(btrim(job_title)) BETWEEN 2 AND 100),
  -- scrypt$N$r$p$salt$hash (see server/auth/passwords.ts).
  password_hash text NOT NULL CHECK (password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]{16,}\$[A-Za-z0-9_-]{32,}$'),
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- An account maps to at most one support-team profile; the profile names the
-- account through the auth_subject column reserved for this in Stage 8.
ALTER TABLE analysts
  ADD CONSTRAINT analysts_auth_subject_user FOREIGN KEY (auth_subject) REFERENCES users (id);

-- ---------------------------------------------------------------------------
-- Server-side sessions
-- ---------------------------------------------------------------------------

CREATE TABLE sessions (
  -- SHA-256 of the random token held in the browser's HttpOnly cookie.
  token_hash          bytea PRIMARY KEY CHECK (length(token_hash) = 32),
  user_id             text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at          timestamptz NOT NULL,
  last_seen_at        timestamptz NOT NULL,
  -- Idle expiry: moves forward with use, never past the absolute expiry.
  expires_at          timestamptz NOT NULL,
  absolute_expires_at timestamptz NOT NULL,
  CONSTRAINT sessions_expiry_order CHECK (expires_at <= absolute_expires_at AND created_at <= absolute_expires_at)
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- ---------------------------------------------------------------------------
-- Ticket ownership and audit identity
-- ---------------------------------------------------------------------------

-- The requester account that submitted the ticket (null for tickets entered
-- by support staff on someone's behalf, and for historical tickets).
ALTER TABLE tickets ADD COLUMN requester_user_id text REFERENCES users (id);
CREATE INDEX tickets_requester_user_idx ON tickets (requester_user_id);

-- The authenticated account that recorded each new history row, and its role
-- at the time. Historical (seeded) rows keep their recorded display names
-- and leave these null.
ALTER TABLE activity_events
  ADD COLUMN recorded_by_user_id text REFERENCES users (id),
  ADD COLUMN recorded_by_role    user_role,
  ADD CONSTRAINT activity_events_recorded_by_shape CHECK ((recorded_by_user_id IS NULL) = (recorded_by_role IS NULL));
ALTER TABLE investigation_notes ADD COLUMN recorded_by_user_id text REFERENCES users (id);
ALTER TABLE escalations ADD COLUMN recorded_by_user_id text REFERENCES users (id);

-- The ticket guard from 0001, extended: the requester account is part of the
-- intake details. It can be linked once (an existing ticket attached to its
-- requester's new account) but never changed or removed afterwards.
CREATE OR REPLACE FUNCTION guard_ticket_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'tickets cannot be deleted' USING ERRCODE = 'restrict_violation';
  END IF;
  IF (NEW.id, NEW.title, NEW.description, NEW.requester, NEW.requester_role, NEW.department, NEW.application,
      NEW.module, NEW.category, NEW.impact_scope, NEW.patient_care_impact, NEW.impact_description,
      NEW.workaround, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.title, OLD.description, OLD.requester, OLD.requester_role, OLD.department, OLD.application,
      OLD.module, OLD.category, OLD.impact_scope, OLD.patient_care_impact, OLD.impact_description,
      OLD.workaround, OLD.created_at) THEN
    RAISE EXCEPTION 'ticket % intake details cannot be changed', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.requester_user_id IS NOT NULL AND NEW.requester_user_id IS DISTINCT FROM OLD.requester_user_id THEN
    RAISE EXCEPTION 'ticket % requester account cannot be changed', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.resolved_at IS NOT NULL AND
     (NEW.root_cause, NEW.resolution_summary, NEW.validation_performed, NEW.resolved_at, NEW.resolved_by)
     IS DISTINCT FROM
     (OLD.root_cause, OLD.resolution_summary, OLD.validation_performed, OLD.resolved_at, OLD.resolved_by) THEN
    RAISE EXCEPTION 'ticket % resolution cannot be rewritten', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  IF OLD.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'ticket % is closed and read-only', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'ticket % version must advance by one', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  IF NEW.updated_at < OLD.updated_at THEN
    RAISE EXCEPTION 'ticket % updated_at cannot move backwards', OLD.id USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$;
