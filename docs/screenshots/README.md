# Screenshots

Captured from the public [recruiter demo](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)
([how it is built](../recruiter-demo.md)), which runs ResolveDesk's own pages on the fixed synthetic dataset. They
contain no real patient or staff information, and no credentials: the demo has no sign-in. Desktop captures are
1440 px wide; the phone capture is 390 px.

The README shows the dashboard, the ticket detail and the resolution and validation captures.

## Role selector

The demo's entry page: choose a role, choose a guided incident, or open the full-stack source.

![Explore ResolveDesk role selector](01-role-selector.png)

## Support Operations Dashboard (Application Analyst)

Metrics derived from the ticket data, and the most recent tickets.

![Support Operations Dashboard](02-analyst-dashboard.png)

## Ticket queue

Every ticket, with search, filters, sorting, and priority and status badges.

![Ticket queue](03-ticket-queue.png)

## Ticket detail: EHR / LIS results incident

INC-1001, CBC results not appearing in the EHR, with the option to work it as a guided incident.

![Ticket detail for INC-1001](04-ticket-detail-ehr-lis.png)

## Investigation notes and activity timeline

The investigation in order: LIS result confirmed, failed outbound ORU result message found in the interface
queue, provider cross-reference corrected, delivery verified; then the audit timeline.

![Investigation notes and activity timeline for INC-1001](05-investigation-timeline.png)

## Escalation to the Interface Team

INC-1008, a pathology report escalated to the Interface Team with its reason, notes and change reference,
awaiting a response.

![Escalation history for INC-1008](06-interface-escalation.png)

## Root cause, resolution and validation

The documented root cause, corrective action and validation, required before a ticket can be resolved, and the
closure review.

![Root cause, resolution and validation for INC-1001](07-resolution-validation.png)

## Requester: My Tickets

A requester sees only the tickets they submitted, and their progress.

![My Tickets for a requester](08-requester-my-tickets.png)

On a phone:

![My Tickets on a 390 px phone screen](08-requester-my-tickets-phone.png)

## Support Administrator: Users (read-only)

![Read-only Users page](09-admin-users.png)
