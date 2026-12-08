-- ResolveDesk by ProbeSyQ: initial relational schema (Stage 8).
--
-- The database is the authoritative store for tickets and their audit history.
-- Workflow rules are enforced by the API using the shared domain modules; the
-- constraints and triggers below are a second line of defence that keeps the
-- stored data consistent even if a bug or a manual query tries otherwise.
--
-- All data is synthetic. Nothing here is designed or certified for PHI.

-- ---------------------------------------------------------------------------
-- Controlled vocabularies (mirroring src/types/ticket.ts; verified by tests)
-- ---------------------------------------------------------------------------

CREATE DOMAIN ticket_status AS text
  CHECK (VALUE IN ('New', 'Open', 'In Progress', 'Pending', 'Escalated', 'Resolved', 'Closed'));

CREATE DOMAIN ticket_priority AS text
  CHECK (VALUE IN ('Critical', 'High', 'Medium', 'Low'));

CREATE DOMAIN ticket_category AS text
  CHECK (VALUE IN ('EHR Application', 'LIS', 'Interface / HL7', 'Access / Security', 'Clinical Workflow',
                   'Configuration', 'Patient Identity', 'Reporting', 'Hardware / Peripheral', 'Enhancement Request'));

CREATE DOMAIN application_name AS text
  CHECK (VALUE IN ('EHR', 'LIS', 'Laboratory Results', 'Orders', 'Patient Registration', 'Clinical Documentation',
                   'Interface Engine', 'User Access', 'Reporting', 'Radiology', 'Pharmacy'));

CREATE DOMAIN department_name AS text
  CHECK (VALUE IN ('Emergency Department', 'Laboratory', 'Nursing', 'Hospital Medicine', 'Outpatient Clinic',
                   'Registration', 'Pharmacy', 'Radiology', 'Health Information Management'));

CREATE DOMAIN impact_scope AS text
  CHECK (VALUE IN ('Single User', 'Multiple Users', 'Single Department', 'Multiple Departments', 'Organization-wide'));

CREATE DOMAIN analyst_role AS text
  CHECK (VALUE IN ('EHR Analyst', 'LIS Analyst', 'Clinical Applications Analyst', 'Interface Analyst',
                   'Senior Application Analyst'));

CREATE DOMAIN escalation_destination AS text
  CHECK (VALUE IN ('Senior Application Analyst', 'Interface Team', 'Infrastructure Team', 'Security Team',
                   'Vendor Support', 'Database Team'));

CREATE DOMAIN activity_event_type AS text
  CHECK (VALUE IN ('created', 'assigned', 'status_changed', 'priority_changed', 'note_added', 'escalated',
                   'resolution_added', 'validation_completed', 'resolved', 'closed'));

-- ---------------------------------------------------------------------------
-- Analysts
-- ---------------------------------------------------------------------------

CREATE TABLE analysts (
  id           text PRIMARY KEY CHECK (id ~ '^AN-[0-9]{3,6}$'),
  name         text NOT NULL UNIQUE CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  role         analyst_role NOT NULL,
  -- Prepared for Stage 9: the subject identifier issued by a future sign-in
  -- provider. No credentials or passwords are ever stored in this table.
  auth_subject text UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------------

-- Incident numbers (INC-1001, INC-1002, ...). nextval() is safe under
-- concurrency; a rolled-back creation may leave a gap, which is acceptable.
CREATE SEQUENCE ticket_number_seq AS integer START WITH 1001 MINVALUE 1001;

CREATE TABLE tickets (
  id                   text PRIMARY KEY CHECK (id ~ '^INC-[0-9]{4,7}$'),
  title                text NOT NULL,
  description          text NOT NULL,
  requester            text NOT NULL,
  requester_role       text NOT NULL,
  department           department_name NOT NULL,
  application          application_name NOT NULL,
  module               text,
  category             ticket_category NOT NULL,
  priority             ticket_priority NOT NULL,
  status               ticket_status NOT NULL,
  impact_scope         impact_scope NOT NULL,
  patient_care_impact  boolean NOT NULL,
  impact_description   text NOT NULL,
  workaround           text,
  assigned_analyst_id  text REFERENCES analysts (id),
  root_cause           text,
  resolution_summary   text,
  validation_performed text,
  resolved_at          timestamptz,
  resolved_by          text,
  closed_at            timestamptz,
  closed_by            text,
  closure_note         text,
  created_at           timestamptz NOT NULL,
  updated_at           timestamptz NOT NULL,
  -- Optimistic-locking version: every saved change increments it by one.
  version              integer NOT NULL DEFAULT 1 CHECK (version >= 1),

  CONSTRAINT tickets_updated_after_created CHECK (updated_at >= created_at),
  CONSTRAINT tickets_assigned_unless_new CHECK (status = 'New' OR assigned_analyst_id IS NOT NULL),
  CONSTRAINT tickets_resolution_matches_status
    CHECK ((status IN ('Resolved', 'Closed')) = (resolved_at IS NOT NULL)),
  CONSTRAINT tickets_resolution_documented
    CHECK (resolved_at IS NULL OR (root_cause IS NOT NULL AND resolution_summary IS NOT NULL
                                   AND validation_performed IS NOT NULL AND resolved_by IS NOT NULL)),
  CONSTRAINT tickets_closure_matches_status CHECK ((status = 'Closed') = (closed_at IS NOT NULL)),
  CONSTRAINT tickets_closure_documented
    CHECK (closed_at IS NULL OR (closed_by IS NOT NULL AND closure_note IS NOT NULL AND closed_at >= resolved_at))
);

CREATE INDEX tickets_status_idx ON tickets (status);
CREATE INDEX tickets_assigned_analyst_idx ON tickets (assigned_analyst_id);

-- ---------------------------------------------------------------------------
-- Investigation notes, escalations and the activity history (append-only)
-- ---------------------------------------------------------------------------

CREATE TABLE investigation_notes (
  id                text PRIMARY KEY,
  ticket_id         text NOT NULL REFERENCES tickets (id),
  position          integer NOT NULL CHECK (position >= 1),
  created_at        timestamptz NOT NULL,
  author            text NOT NULL,
  author_analyst_id text REFERENCES analysts (id),
  title             text NOT NULL,
  detail            text NOT NULL,
  UNIQUE (ticket_id, position)
);

CREATE TABLE escalations (
  id                     text PRIMARY KEY,
  ticket_id              text NOT NULL REFERENCES tickets (id),
  position               integer NOT NULL CHECK (position >= 1),
  destination            escalation_destination NOT NULL,
  reason                 text NOT NULL,
  notes                  text NOT NULL,
  escalated_at           timestamptz NOT NULL,
  escalated_by           text NOT NULL,
  escalated_by_analyst_id text REFERENCES analysts (id),
  external_reference     text,
  UNIQUE (ticket_id, position)
);

CREATE TABLE activity_events (
  id               text PRIMARY KEY,
  ticket_id        text NOT NULL REFERENCES tickets (id),
  position         integer NOT NULL CHECK (position >= 1),
  occurred_at      timestamptz NOT NULL,
  type             activity_event_type NOT NULL,
  actor            text NOT NULL,
  actor_analyst_id text REFERENCES analysts (id),
  message          text NOT NULL,
  -- A recorded change of status, priority or assignment: change_to is present
  -- whenever there is a change; change_from is null for a first assignment.
  change_from      text,
  change_to        text,
  CONSTRAINT activity_events_change_shape CHECK (change_from IS NULL OR change_to IS NOT NULL),
  UNIQUE (ticket_id, position)
);

-- Rows in these tables are history: they are written once and never edited
-- or deleted. (The development-only reset command uses TRUNCATE.)
CREATE FUNCTION reject_history_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER investigation_notes_append_only BEFORE UPDATE OR DELETE ON investigation_notes
  FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER escalations_append_only BEFORE UPDATE OR DELETE ON escalations
  FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER activity_events_append_only BEFORE UPDATE OR DELETE ON activity_events
  FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- Tickets are never deleted; intake details never change after creation; a
-- documented resolution or closure is never rewritten; and each update moves
-- the version forward by exactly one.
CREATE FUNCTION guard_ticket_update() RETURNS trigger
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

CREATE TRIGGER tickets_guard BEFORE UPDATE OR DELETE ON tickets
  FOR EACH ROW EXECUTE FUNCTION guard_ticket_update();
