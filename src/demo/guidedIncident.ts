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
      label: 'Investigation to validated closure',
      focus:
        'Follow the investigation notes from the LIS to the interface queue, then the root cause, corrective action and validation recorded before resolution and closure.',
    },
    {
      ticketId: 'INC-1005',
      label: 'Escalation and resumed investigation',
      focus:
        'See the priority raised to Critical, the escalation to the Infrastructure Team, and the investigation resumed once service was restored.',
    },
    {
      ticketId: 'INC-1008',
      label: 'Finish an escalated incident',
      focus:
        'This ticket is waiting on the Interface Team. Resume the investigation, add a note, resolve it with root cause and validation, then close it.',
    },
  ] satisfies GuidedStop[],
} as const;

export const GUIDED_INCIDENT_START = `/tickets/${GUIDED_INCIDENT.stops[0].ticketId}`;

/** The guided stop for a path such as /tickets/INC-1001, if it is one. */
export function guidedStopFor(pathname: string): { stop: GuidedStop; index: number } | null {
  const index = GUIDED_INCIDENT.stops.findIndex((s) => pathname === `/tickets/${s.ticketId}`);
  return index === -1 ? null : { stop: GUIDED_INCIDENT.stops[index], index };
}
