import type { Ticket } from '../types/ticket';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const startsWith = <T>(list: readonly T[], prefix: readonly T[]) =>
  list.length >= prefix.length && prefix.every((item, i) => same(item, list[i]));

/**
 * True if `candidate` is a later state of `original`: the intake details are
 * unchanged and the original's notes, escalations and audit events are all
 * still there, unaltered and in order, with new records only appended. A
 * documented resolution or closure is never rewritten.
 *
 * The server checks every change against the stored state with this before
 * saving it: the audit history is append-only.
 */
export function isLaterStateOf(original: Ticket, candidate: Ticket): boolean {
  const intake = (t: Ticket) => [
    t.id,
    t.title,
    t.description,
    t.requester,
    t.requesterRole,
    t.department,
    t.application,
    t.module,
    t.category,
    t.impact,
    t.createdAt,
  ];
  const outcome = (t: Ticket) => [t.rootCause, t.resolutionSummary, t.validationPerformed, t.resolvedAt, t.resolvedBy];
  const closure = (t: Ticket) => [t.closedAt, t.closedBy, t.closureNote];
  return (
    same(intake(original), intake(candidate)) &&
    startsWith(candidate.activityTimeline, original.activityTimeline) &&
    startsWith(candidate.troubleshootingNotes, original.troubleshootingNotes) &&
    startsWith(candidate.escalations, original.escalations) &&
    (original.resolvedAt === null || same(outcome(original), outcome(candidate))) &&
    (original.closedAt === null || same(closure(original), closure(candidate)))
  );
}
