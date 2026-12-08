import { beforeEach, describe, expect, it } from 'vitest';
import { TicketActionError } from '../../src/services/ticketErrors';
import { VALID_DRAFT } from '../../src/test/fixtures';
import type { Ticket } from '../../src/types/ticket';
import { STALE_SAVE_MESSAGE } from '../ticketCommands';
import { asAnalyst, createStack, databaseFingerprint, db, resetTestDatabase } from './harness';

/**
 * Atomicity and optimistic concurrency, tested against PostgreSQL.
 *
 * `afterWrite` runs inside the transaction after every row of a change has
 * been written and before COMMIT; making it fail proves the whole change is
 * rolled back. Concurrency tests send real simultaneous requests.
 */

beforeEach(resetTestDatabase);

const RESOLUTION = {
  rootCause: 'The receiving interface listener was unavailable, causing outbound ORU result messages to remain queued.',
  resolutionSummary: 'The destination listener was restored and failed outbound result messages were reprocessed.',
  validationPerformed: 'Three synthetic laboratory results were confirmed in the receiving EHR with the expected final status.',
};
const ESCALATION = {
  destination: 'Vendor Support',
  reason: 'Outbound ORU messages fail after application-level troubleshooting.',
  notes: 'Confirmed the result is final in the LIS and the outbound message was generated. Vendor review requested.',
  reference: 'VND-90211',
};
const NOTE = { title: 'Queue reviewed', details: 'Outbound queue reviewed; 14 messages held for the ED feed.' };

/** A stack whose transactions fail at the very last step, after all writes. */
function failingStack(when: (ticket: Ticket) => boolean = () => true) {
  return createStack({
    afterWrite: async (client, ticket) => {
      if (!when(ticket)) return;
      // A real database error inside the transaction (not just a thrown exception).
      await client.query('SELECT 1 / 0');
    },
  });
}

describe('atomic workflow changes', () => {
  it.each([
    ['resolve (three events, outcome fields, status)', 'INC-1013', (s: ReturnType<typeof asAnalyst>) => s.resolveTicket('INC-1013', RESOLUTION)],
    ['escalate (escalation record, two events, status)', 'INC-1013', (s: ReturnType<typeof asAnalyst>) => s.escalateTicket('INC-1013', ESCALATION)],
    ['close (event, closure fields, status)', 'INC-1012', (s: ReturnType<typeof asAnalyst>) => s.closeTicket('INC-1012', { closureNote: 'Reviewed and confirmed by the department.' })],
    ['add a note (note and event)', 'INC-1013', (s: ReturnType<typeof asAnalyst>) => s.addInvestigationNote('INC-1013', NOTE)],
  ])('%s: a failure before COMMIT leaves no trace', async (_, ticketId, act) => {
    const fingerprint = await databaseFingerprint();
    const before = await asAnalyst(createStack().service).getTicketById(ticketId);

    const failing = asAnalyst(failingStack().service);
    await expect(act(failing)).rejects.toMatchObject({ name: 'TicketServiceUnavailableError' });

    expect(await databaseFingerprint()).toEqual(fingerprint);
    expect(await asAnalyst(createStack().service).getTicketById(ticketId)).toEqual(before);

    // The same change succeeds afterwards: nothing half-written is in the way.
    await expect(act(asAnalyst(createStack().service))).resolves.toBeDefined();
  });

  it('create: a failure before COMMIT stores no ticket and no history', async () => {
    const fingerprint = await databaseFingerprint();
    await expect(failingStack().service.createTicket(VALID_DRAFT)).rejects.toMatchObject({ name: 'TicketServiceUnavailableError' });
    expect(await databaseFingerprint()).toEqual(fingerprint);
    // The reserved number is not reused (sequences never roll back); numbering simply continues.
    expect((await createStack().service.createTicket(VALID_DRAFT)).id).toBe('INC-1026');
  });
});

describe('optimistic concurrency', () => {
  it('of simultaneous changes based on the same state, exactly one is saved', async () => {
    const sessions = Array.from({ length: 6 }, () => asAnalyst(createStack().service));
    const basis = await sessions[0].basis('INC-1013');
    const fingerprint = await databaseFingerprint();

    const results = await Promise.allSettled(
      sessions.map((s, i) =>
        i % 2 === 0
          ? s.addInvestigationNote('INC-1013', { ...NOTE, title: `Queue reviewed ${i}`, basedOn: basis })
          : s.updateTicketPriority('INC-1013', { priority: i === 1 ? 'Critical' : 'Low', reason: 'Impact re-assessed with the ED lead.', basedOn: basis }),
      ),
    );

    const saved = results.filter((r) => r.status === 'fulfilled');
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(saved).toHaveLength(1);
    expect(refused).toHaveLength(5);
    for (const { reason } of refused) {
      expect(reason).toBeInstanceOf(TicketActionError);
      expect(reason.reason).toBe('stale');
    }

    // Only the winning change was recorded: one event, one version step.
    const after = await databaseFingerprint();
    expect(after.events).toBe(fingerprint.events + 1);
    expect(after.versions).toBe(fingerprint.versions + 1);
    const ticket = (await sessions[0].getTicketById('INC-1013'))!;
    expect(ticket.activityTimeline.at(-1)!.id).not.toBe(basis);
    expect(ticket.activityTimeline.filter((e) => e.timestamp === ticket.updatedAt)).toHaveLength(1);
  });

  it('two analysts resolving at the same moment: one resolution, one refusal', async () => {
    const [a, b] = [asAnalyst(createStack().service), asAnalyst(createStack().service)];
    const basis = await a.basis('INC-1013');
    const results = await Promise.allSettled([
      a.resolveTicket('INC-1013', { ...RESOLUTION, basedOn: basis }),
      b.resolveTicket('INC-1013', { ...RESOLUTION, basedOn: basis }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    const ticket = (await a.getTicketById('INC-1013'))!;
    expect(ticket.activityTimeline.filter((e) => e.type === 'resolved')).toHaveLength(1);
    expect(ticket.activityTimeline.filter((e) => e.type === 'validation_completed')).toHaveLength(1);
  });

  it('a change that loses the race between reading and writing is refused by the version check', async () => {
    // Hold the first change open inside its transaction (after its UPDATE),
    // let a second change read the same state, then release the first.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let reached!: () => void;
    const reachedWrite = new Promise<void>((resolve) => (reached = resolve));
    const slow = asAnalyst(
      createStack({
        afterWrite: async () => {
          reached();
          await held;
        },
      }).service,
    );
    const fast = asAnalyst(createStack().service);
    const basis = await fast.basis('INC-1013');

    const first = slow.addInvestigationNote('INC-1013', { ...NOTE, basedOn: basis });
    await reachedWrite;
    // The second request reads the committed (old) state, passes every check,
    // then waits on the row lock held by the first and finds the version moved.
    const second = fast.updateTicketPriority('INC-1013', { priority: 'Critical', reason: 'Department-wide impact confirmed.', basedOn: basis });
    await new Promise((resolve) => setTimeout(resolve, 150));
    release();

    await expect(first).resolves.toMatchObject({ id: 'INC-1013' });
    await expect(second).rejects.toMatchObject({ reason: 'stale', errors: { form: STALE_SAVE_MESSAGE } });
    const ticket = (await fast.getTicketById('INC-1013'))!;
    expect(ticket.priority).not.toBe('Critical');
    expect(ticket.activityTimeline.at(-1)!.type).toBe('note_added');
  });
});

describe('versions', () => {
  it('advance by one per saved change and never for refused ones', async () => {
    const s = asAnalyst(createStack().service);
    const version = async () => (await db.query(`SELECT version FROM tickets WHERE id = 'INC-1013'`)).rows[0].version;
    expect(await version()).toBe(1);
    await s.addInvestigationNote('INC-1013', NOTE);
    await s.escalateTicket('INC-1013', ESCALATION); // two events, one change
    expect(await version()).toBe(3);
    await expect(s.escalateTicket('INC-1013', ESCALATION)).rejects.toBeInstanceOf(TicketActionError);
    expect(await version()).toBe(3);
  });
});
