import type { UserRole } from '../../src/auth/permissions';
import type { ActivityEvent, Analyst, EscalationRecord, Ticket, TroubleshootingNote } from '../../src/types/ticket';
import { parseTicketRecord } from '../../src/utils/ticketSchema';
import type { Queryable } from './pool';

/**
 * Maps tickets to and from the relational schema. Parameterized SQL only.
 *
 * Stored data is treated as untrusted: every ticket read from the database is
 * rebuilt and checked by the shared `parseTicketRecord` (types, controlled
 * vocabularies, and consistency with its own audit history) before use.
 */

/** A ticket as stored, with the optimistic-locking version it was read at. */
export interface StoredTicket {
  ticket: Ticket;
  version: number;
  /** The requester account that submitted the ticket, if it was submitted by a signed-in requester. */
  requesterUserId: string | null;
}

/** The signed-in account recording new history rows (audit identity). */
export interface RecordedBy {
  userId: string;
  role: UserRole;
}

/** The stored row no longer has the version a change was based on. */
export class ConcurrentUpdateError extends Error {
  constructor(id: string) {
    super(`Ticket ${id} was changed by another request.`);
    this.name = 'ConcurrentUpdateError';
  }
}

/** A stored ticket failed validation; it is never shown or modified. */
export class InvalidStoredTicketError extends Error {
  constructor(id: string) {
    super(`Stored ticket ${id} failed validation.`);
    this.name = 'InvalidStoredTicketError';
  }
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const toIso = (value: string): string => new Date(value).toISOString();
const toIsoOrNull = (value: string | null): string | null => (value === null ? null : toIso(value));

// One statement per read, so a ticket and its history always come from the
// same snapshot even while other requests are saving changes.
const SELECT_TICKETS = `
  SELECT t.*,
    COALESCE((SELECT json_agg(json_build_object(
        'id', n.id, 'createdAt', n.created_at, 'author', n.author, 'title', n.title, 'detail', n.detail)
        ORDER BY n.position) FROM investigation_notes n WHERE n.ticket_id = t.id), '[]'::json) AS notes,
    COALESCE((SELECT json_agg(json_build_object(
        'id', x.id, 'destination', x.destination, 'reason', x.reason, 'notes', x.notes,
        'escalatedAt', x.escalated_at, 'escalatedBy', x.escalated_by, 'externalReference', x.external_reference)
        ORDER BY x.position) FROM escalations x WHERE x.ticket_id = t.id), '[]'::json) AS escalations,
    COALESCE((SELECT json_agg(json_build_object(
        'id', e.id, 'timestamp', e.occurred_at, 'type', e.type, 'actor', e.actor, 'message', e.message,
        'changeFrom', e.change_from, 'changeTo', e.change_to)
        ORDER BY e.position) FROM activity_events e WHERE e.ticket_id = t.id), '[]'::json) AS events
  FROM tickets t`;

const ORDER_BY_NUMBER = `ORDER BY substring(t.id FROM 5)::integer`;

interface TicketRow {
  id: string;
  title: string;
  description: string;
  requester: string;
  requester_role: string;
  department: string;
  application: string;
  module: string | null;
  category: string;
  priority: string;
  status: string;
  impact_scope: string;
  patient_care_impact: boolean;
  impact_description: string;
  workaround: string | null;
  assigned_analyst_id: string | null;
  root_cause: string | null;
  resolution_summary: string | null;
  validation_performed: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  closed_at: string | null;
  closed_by: string | null;
  closure_note: string | null;
  created_at: string;
  updated_at: string;
  version: number;
  requester_user_id: string | null;
  notes: { id: string; createdAt: string; author: string; title: string; detail: string }[];
  escalations: (Omit<EscalationRecord, 'escalatedAt'> & { escalatedAt: string })[];
  events: { id: string; timestamp: string; type: string; actor: string; message: string; changeFrom: string | null; changeTo: string | null }[];
}

/** Builds the domain record from a row; `parseTicketRecord` then validates it. */
function toRecord(row: TicketRow): unknown {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    requester: row.requester,
    requesterRole: row.requester_role,
    department: row.department,
    application: row.application,
    module: row.module,
    category: row.category,
    priority: row.priority,
    status: row.status,
    impact: {
      scope: row.impact_scope,
      patientCareImpact: row.patient_care_impact,
      description: row.impact_description,
      workaround: row.workaround,
    },
    assignedAnalystId: row.assigned_analyst_id,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    troubleshootingNotes: row.notes.map((n) => ({ ...n, createdAt: toIso(n.createdAt) })),
    rootCause: row.root_cause,
    escalations: row.escalations.map((x) => ({ ...x, escalatedAt: toIso(x.escalatedAt) })),
    resolutionSummary: row.resolution_summary,
    validationPerformed: row.validation_performed,
    resolvedAt: toIsoOrNull(row.resolved_at),
    resolvedBy: row.resolved_by,
    closedAt: toIsoOrNull(row.closed_at),
    closedBy: row.closed_by,
    closureNote: row.closure_note,
    activityTimeline: row.events.map((e) => ({
      id: e.id,
      timestamp: toIso(e.timestamp),
      type: e.type,
      actor: e.actor,
      message: e.message,
      change: e.changeTo === null ? null : { from: e.changeFrom, to: e.changeTo },
    })),
  };
}

export async function listAnalysts(db: Queryable): Promise<Analyst[]> {
  const { rows } = await db.query<Analyst>('SELECT id, name, role FROM analysts ORDER BY id');
  return rows;
}

export interface LoadOptions {
  /** Called with the id of each stored ticket that fails validation (and is left out). */
  onInvalid?: (id: string) => void;
}

function parseRows(rows: readonly TicketRow[], analysts: readonly Analyst[], options: LoadOptions): StoredTicket[] {
  const tickets: StoredTicket[] = [];
  for (const row of rows) {
    const ticket = parseTicketRecord(toRecord(row), analysts);
    if (ticket) tickets.push({ ticket, version: row.version, requesterUserId: row.requester_user_id });
    else options.onInvalid?.(row.id);
  }
  return tickets;
}

/** Every valid ticket, in incident-number order. */
export async function listTickets(db: Queryable, analysts: readonly Analyst[], options: LoadOptions = {}): Promise<StoredTicket[]> {
  const { rows } = await db.query<TicketRow>(`${SELECT_TICKETS} ${ORDER_BY_NUMBER}`);
  return parseRows(rows, analysts, options);
}

/** The valid tickets submitted by one requester account, in incident-number order. */
export async function listTicketsByRequester(
  db: Queryable,
  userId: string,
  analysts: readonly Analyst[],
  options: LoadOptions = {},
): Promise<StoredTicket[]> {
  const { rows } = await db.query<TicketRow>(`${SELECT_TICKETS} WHERE t.requester_user_id = $1 ${ORDER_BY_NUMBER}`, [userId]);
  return parseRows(rows, analysts, options);
}

/**
 * One ticket by id (case-insensitive), or null if there is none.
 * Throws InvalidStoredTicketError if the stored record fails validation.
 */
export async function findTicket(db: Queryable, id: string, analysts: readonly Analyst[]): Promise<StoredTicket | null> {
  const { rows } = await db.query<TicketRow>(`${SELECT_TICKETS} WHERE t.id = upper($1)`, [id]);
  if (rows.length === 0) return null;
  const ticket = parseTicketRecord(toRecord(rows[0]), analysts);
  if (!ticket) throw new InvalidStoredTicketError(rows[0].id);
  return { ticket, version: rows[0].version, requesterUserId: rows[0].requester_user_id };
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/** The analyst id for a recorded display name, when the name belongs to the support team. */
const analystIdFor = (name: string, analysts: readonly Analyst[]) => analysts.find((a) => a.name === name)?.id ?? null;

type Column = readonly [name: string, type: string];

/**
 * Inserts rows in one statement. The values travel as a single JSON
 * parameter and are expanded by jsonb_to_recordset; table and column names
 * are fixed constants from this module, never input.
 */
async function insertRows(db: Queryable, table: string, columns: readonly Column[], rows: readonly Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const names = columns.map(([name]) => name).join(', ');
  const definitions = columns.map(([name, type]) => `${name} ${type}`).join(', ');
  await db.query(`INSERT INTO ${table} (${names}) SELECT ${names} FROM jsonb_to_recordset($1::jsonb) AS x(${definitions})`, [
    JSON.stringify(rows),
  ]);
}

const TICKET_COLUMNS: readonly Column[] = [
  ['id', 'text'],
  ['title', 'text'],
  ['description', 'text'],
  ['requester', 'text'],
  ['requester_role', 'text'],
  ['department', 'text'],
  ['application', 'text'],
  ['module', 'text'],
  ['category', 'text'],
  ['priority', 'text'],
  ['status', 'text'],
  ['impact_scope', 'text'],
  ['patient_care_impact', 'boolean'],
  ['impact_description', 'text'],
  ['workaround', 'text'],
  ['assigned_analyst_id', 'text'],
  ['root_cause', 'text'],
  ['resolution_summary', 'text'],
  ['validation_performed', 'text'],
  ['resolved_at', 'timestamptz'],
  ['resolved_by', 'text'],
  ['closed_at', 'timestamptz'],
  ['closed_by', 'text'],
  ['closure_note', 'text'],
  ['created_at', 'timestamptz'],
  ['updated_at', 'timestamptz'],
  ['requester_user_id', 'text'],
];

const NOTE_COLUMNS: readonly Column[] = [
  ['id', 'text'],
  ['ticket_id', 'text'],
  ['position', 'integer'],
  ['created_at', 'timestamptz'],
  ['author', 'text'],
  ['author_analyst_id', 'text'],
  ['title', 'text'],
  ['detail', 'text'],
  ['recorded_by_user_id', 'text'],
];

const ESCALATION_COLUMNS: readonly Column[] = [
  ['id', 'text'],
  ['ticket_id', 'text'],
  ['position', 'integer'],
  ['destination', 'text'],
  ['reason', 'text'],
  ['notes', 'text'],
  ['escalated_at', 'timestamptz'],
  ['escalated_by', 'text'],
  ['escalated_by_analyst_id', 'text'],
  ['external_reference', 'text'],
  ['recorded_by_user_id', 'text'],
];

const EVENT_COLUMNS: readonly Column[] = [
  ['id', 'text'],
  ['ticket_id', 'text'],
  ['position', 'integer'],
  ['occurred_at', 'timestamptz'],
  ['type', 'text'],
  ['actor', 'text'],
  ['actor_analyst_id', 'text'],
  ['message', 'text'],
  ['change_from', 'text'],
  ['change_to', 'text'],
  ['recorded_by_user_id', 'text'],
  ['recorded_by_role', 'text'],
];

/** History records appended to a ticket, with their positions (1-based, after `from` existing records). */
interface Appended {
  ticketId: string;
  notes: { record: TroubleshootingNote; from: number }[];
  escalations: { record: EscalationRecord; from: number }[];
  events: { record: ActivityEvent; from: number }[];
}

const appended = <T>(records: readonly T[], alreadyStored: number) =>
  records.slice(alreadyStored).map((record, i) => ({ record, from: alreadyStored + i + 1 }));

async function insertHistory(db: Queryable, additions: readonly Appended[], analysts: readonly Analyst[], recordedBy: RecordedBy | null) {
  const userId = recordedBy?.userId ?? null;
  await insertRows(
    db,
    'investigation_notes',
    NOTE_COLUMNS,
    additions.flatMap(({ ticketId, notes }) =>
      notes.map(({ record: n, from }) => ({
        id: n.id,
        ticket_id: ticketId,
        position: from,
        created_at: n.createdAt,
        author: n.author,
        author_analyst_id: analystIdFor(n.author, analysts),
        title: n.title,
        detail: n.detail,
        recorded_by_user_id: userId,
      })),
    ),
  );
  await insertRows(
    db,
    'escalations',
    ESCALATION_COLUMNS,
    additions.flatMap(({ ticketId, escalations }) =>
      escalations.map(({ record: x, from }) => ({
        id: x.id,
        ticket_id: ticketId,
        position: from,
        destination: x.destination,
        reason: x.reason,
        notes: x.notes,
        escalated_at: x.escalatedAt,
        escalated_by: x.escalatedBy,
        escalated_by_analyst_id: analystIdFor(x.escalatedBy, analysts),
        external_reference: x.externalReference,
        recorded_by_user_id: userId,
      })),
    ),
  );
  await insertRows(
    db,
    'activity_events',
    EVENT_COLUMNS,
    additions.flatMap(({ ticketId, events }) =>
      events.map(({ record: e, from }) => ({
        id: e.id,
        ticket_id: ticketId,
        position: from,
        occurred_at: e.timestamp,
        type: e.type,
        actor: e.actor,
        actor_analyst_id: analystIdFor(e.actor, analysts),
        message: e.message,
        change_from: e.change?.from ?? null,
        change_to: e.change?.to ?? null,
        recorded_by_user_id: userId,
        recorded_by_role: recordedBy?.role ?? null,
      })),
    ),
  );
}

export interface InsertOptions {
  /** The requester account that submitted each ticket, if any. */
  requesterUserId?: (ticket: Ticket) => string | null;
  /** The signed-in account creating the tickets (null for seed data). */
  recordedBy?: RecordedBy | null;
}

/** Inserts complete tickets and their history (seed data, or a newly created ticket). Call inside a transaction. */
export async function insertTickets(
  db: Queryable,
  tickets: readonly Ticket[],
  analysts: readonly Analyst[],
  { requesterUserId = () => null, recordedBy = null }: InsertOptions = {},
): Promise<void> {
  await insertRows(
    db,
    'tickets',
    TICKET_COLUMNS,
    tickets.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      requester: t.requester,
      requester_role: t.requesterRole,
      department: t.department,
      application: t.application,
      module: t.module,
      category: t.category,
      priority: t.priority,
      status: t.status,
      impact_scope: t.impact.scope,
      patient_care_impact: t.impact.patientCareImpact,
      impact_description: t.impact.description,
      workaround: t.impact.workaround,
      assigned_analyst_id: t.assignedAnalystId,
      root_cause: t.rootCause,
      resolution_summary: t.resolutionSummary,
      validation_performed: t.validationPerformed,
      resolved_at: t.resolvedAt,
      resolved_by: t.resolvedBy,
      closed_at: t.closedAt,
      closed_by: t.closedBy,
      closure_note: t.closureNote,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
      requester_user_id: requesterUserId(t),
    })),
  );
  await insertHistory(
    db,
    tickets.map((t) => ({
      ticketId: t.id,
      notes: appended(t.troubleshootingNotes, 0),
      escalations: appended(t.escalations, 0),
      events: appended(t.activityTimeline, 0),
    })),
    analysts,
    recordedBy,
  );
}

/**
 * Saves a later state of a stored ticket: updates its current fields and
 * appends the new notes, escalations and events. The update only applies if
 * the row still has the version that was read (optimistic locking); otherwise
 * ConcurrentUpdateError is thrown and the caller's transaction rolls back.
 * New history rows record the signed-in account that made the change.
 * Call inside a transaction.
 */
export async function saveTicketChange(
  db: Queryable,
  before: StoredTicket,
  after: Ticket,
  analysts: readonly Analyst[],
  recordedBy: RecordedBy | null,
): Promise<number> {
  const result = await db.query<{ version: number }>(
    `UPDATE tickets SET
       priority = $3, status = $4, assigned_analyst_id = $5, root_cause = $6, resolution_summary = $7,
       validation_performed = $8, resolved_at = $9, resolved_by = $10, closed_at = $11, closed_by = $12,
       closure_note = $13, updated_at = $14, version = version + 1
     WHERE id = $1 AND version = $2
     RETURNING version`,
    [
      after.id,
      before.version,
      after.priority,
      after.status,
      after.assignedAnalystId,
      after.rootCause,
      after.resolutionSummary,
      after.validationPerformed,
      after.resolvedAt,
      after.resolvedBy,
      after.closedAt,
      after.closedBy,
      after.closureNote,
      after.updatedAt,
    ],
  );
  if (result.rowCount !== 1) throw new ConcurrentUpdateError(after.id);

  const { ticket } = before;
  await insertHistory(
    db,
    [
      {
        ticketId: after.id,
        notes: appended(after.troubleshootingNotes, ticket.troubleshootingNotes.length),
        escalations: appended(after.escalations, ticket.escalations.length),
        events: appended(after.activityTimeline, ticket.activityTimeline.length),
      },
    ],
    analysts,
    recordedBy,
  );
  return result.rows[0].version;
}

/** Reserves the next incident number (concurrency-safe). */
export async function nextTicketNumber(db: Queryable): Promise<string> {
  const { rows } = await db.query<{ n: string }>(`SELECT nextval('ticket_number_seq')::text AS n`);
  return `INC-${rows[0].n}`;
}
