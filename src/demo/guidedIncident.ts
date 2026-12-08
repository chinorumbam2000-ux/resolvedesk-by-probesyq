/**
 * The recruiter demo's guided incident: three seeded tickets, read in order,
 * that together walk a laboratory-results problem from the first report to a
 * validated, closed resolution. The tickets are the ordinary synthetic seed
 * data; the guide only points at them. ResolveDesk records the support work:
 * the interface engine, LIS and EHR named in the tickets are separate
 * (fictional) systems that ResolveDesk does not connect to.
 */

export interface GuidedStop {
  ticketId: string;
  label: string;
  /** What to look at on this ticket. */
  focus: string;
}

export const GUIDED_INCIDENT = {
  title: 'Guided incident',
  summary: 'A laboratory result that did not reach the EHR, followed from the first report to validated closure.',
  stops: [
    {
      ticketId: 'INC-1001',
      label: 'Lab result not appearing in the EHR',
      focus:
        'Read the investigation notes in order: the result is confirmed final in the LIS, the outbound HL7 ORU result message is found failed in the interface queue, the provider cross-reference is corrected and the messages resubmitted. Then see the root cause, corrective action and validation recorded before the ticket was resolved and closed.',
    },
    {
      ticketId: 'INC-1005',
      label: 'Escalation and resumed investigation',
      focus:
        'A related result-delivery outage: see the priority raised to Critical, the escalation to the Infrastructure Team with its reference, the investigation resumed when that team restored service, and validation before resolution.',
    },
    {
      ticketId: 'INC-1008',
      label: 'Finish an escalated incident yourself',
      focus:
        'This pathology report ticket is waiting on the Interface Team. Use Resume investigation, Add note to record the corrective action, then Resolve ticket with the root cause and validation, and Close ticket. Your changes last until the page is refreshed.',
    },
  ] satisfies GuidedStop[],
} as const;

export const GUIDED_INCIDENT_START = `/tickets/${GUIDED_INCIDENT.stops[0].ticketId}`;

/** The guided stop for a path such as /tickets/INC-1001, if it is one. */
export function guidedStopFor(pathname: string): { stop: GuidedStop; index: number } | null {
  const index = GUIDED_INCIDENT.stops.findIndex((s) => pathname === `/tickets/${s.ticketId}`);
  return index === -1 ? null : { stop: GUIDED_INCIDENT.stops[index], index };
}
