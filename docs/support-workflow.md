# Support workflow

ResolveDesk models how a healthcare application-support team handles an issue with an EHR, LIS, clinical
application or interface: from the moment a clinician or staff member reports it until the fix has been
proven and reviewed. This document explains the model and the reasons behind its rules.

The rules live in one place, `src/utils/ticketWorkflow.ts`. The browser uses them to guide each form, and the
API runs the same rules again on every request before anything is saved.

## The lifecycle at a glance

```text
Create ─► Triage ─► Assign ─► Investigate ─┬─────────────────────────────► Resolve ─► Close
                                           │                                  ▲
                                           └─► Escalate ─► Resume investigation┘
```

| Status | Meaning |
| --- | --- |
| **New** | Reported and waiting for triage. |
| **Open** | Acknowledged and owned by an analyst; investigation not yet started. |
| **In Progress** | Actively being investigated or worked on. |
| **Pending** | Waiting on the requester, another team or a vendor before work can continue. |
| **Escalated** | Another team's expertise has been requested; the assigned analyst keeps ownership. |
| **Resolved** | Fixed, with a documented root cause, corrective action and validation. Awaiting closure review. |
| **Closed** | Reviewed and closed. Read-only. |

Allowed transitions:

| From | To |
| --- | --- |
| New | Open |
| Open | In Progress, Pending, Escalated |
| In Progress | Open, Pending, Escalated, **Resolved** |
| Pending | Open, In Progress, Escalated |
| Escalated | In Progress (resume investigation) |
| Resolved | **Closed** |
| Closed | none |

Anything not in this table is refused by the API, whoever asks, administrators included.

## 1. Intake

A ticket records what an application analyst needs to start work without a call-back:

- **who is affected:** requester, role and department (for a signed-in requester, taken from their account);
- **what is affected:** application, module, category, a title and a description;
- **clinical and operational impact:** the scope (one user up to the whole organization), whether patient
  care is affected, a description of the impact, and any workaround or downtime procedure in use;
- **priority**, chosen by the reporter and confirmed at triage.

The patient-care question has no default. The reporter must answer it, because it is the first thing an
analyst weighs when deciding what to work on next.

**Data minimization.** Tickets describe system behavior, not patients. There are no patient fields, the form
warns against entering protected health information, and free text that contains obvious patient
identifiers (labelled MRNs or dates of birth, SSN-formatted numbers, a labelled patient name) is refused
with a request to describe the issue without patient details. This check is a safeguard, not a complete PHI
detector; the absence of patient fields and the notice are the primary controls.

## 2. Triage and assignment

An analyst reviews the ticket, confirms or changes its priority (with a reason), and assigns it to the
analyst best placed to work it. The assignment dialog shows each analyst's specialty and current workload.
A ticket must be assigned before its status can change or it can be escalated, so there is always a named
owner.

## 3. Investigation

Investigation notes record what was checked, observed or tested, in order: queue states, error messages,
configuration reviewed, tests performed. Notes are append-only. They become the evidence for the root cause
and give the next analyst, or a reviewer, the full trail.

Every status change, such as moving a ticket to **Pending** while waiting on someone else, requires a reason,
which is recorded in the history.

### Following the problem across systems

Most clinical-system problems are found by checking each system a result or order passes through and finding
where the expected state stops. The synthetic incidents show this pattern:

| Ticket | Where the analyst looked | What the comparison showed |
| --- | --- | --- |
| INC-1015 | Analyzer, middleware, LIS | The analyzers had sent results and the middleware held them; the middleware's LIS connection had been reset by an update. Results entered by hand during downtime were compared before the queue was released, so none were duplicated. |
| INC-1003 | LIS, interface engine, EHR | Corrected results were right in the LIS but stopped at the interface engine, where a route filter passed only final and preliminary results. |
| INC-1020 | LIS, result message, EHR alert rule | The laboratory had phoned every critical result; after an LIS upgrade the message carried HH and LL flags, and the EHR alert rule matched only AA. |
| INC-1009 | LIS build, result message, EHR, quality extract | A unit change on a reused result code mixed mg/dL and mg/L values in EHR trends; the LOINC code was rightly unchanged, so a report that grouped by LOINC without units overstated results. |
| INC-1018 | Turnaround split by stage | Analyzer, interface and EHR filing times were unchanged; the delay was specimens arriving as Routine because the order interface did not translate the ASAP priority code. |
| INC-1006 | LIS test, order interface map, EHR catalog | A new in-house assay was built and mapped but released only to the inpatient order catalog. |

ResolveDesk records this work. It does not connect to analyzers, middleware, an LIS, an EHR or an interface
engine, and it does not send or receive HL7 messages.

## 4. Escalation and return

Some problems sit outside the application analyst's reach. ResolveDesk escalates to:

| Destination | When it is the right call |
| --- | --- |
| Senior Application Analyst | Complex application build or configuration questions beyond the assigned analyst's experience or access. |
| Interface Team | HL7 messages failing, queued or mis-mapped between systems after the application data is confirmed correct. |
| Infrastructure Team | Servers, network, endpoints, printers or services unavailable outside the application. |
| Security Team | Unexpected access or authorization behavior outside normal application role configuration. |
| Database Team | Locking, performance or data-integrity behavior that needs a DBA. |
| Vendor Support | A reproducible application defect or vendor-managed setting that cannot be corrected locally. |

An escalation records the destination, the reason, notes summarizing what has been checked, what remains
unresolved and what help is needed, and optionally an external reference such as a vendor case number.
The assigned analyst stays responsible while another team helps. When the other team responds, the analyst
**resumes the investigation** (Escalated → In Progress), recording why work is resuming. A ticket can be escalated
more than once; every escalation is kept.

## 5. Resolution: root cause, corrective action, validation

A ticket can be resolved only from **In Progress**, and only with three things documented:

1. **Root cause:** why the problem happened, not just what was seen.
2. **Corrective action:** what was changed to fix it.
3. **Validation:** how the fix was confirmed to work.

The resolution form offers validation guidance that fits the kind of issue. For example:

| Issue | Typical validation |
| --- | --- |
| Laboratory result | The result remains Final in the LIS; the result message processed successfully; the result displays correctly in the receiving EHR. |
| Interface | The queue clears; messages receive the expected acknowledgement; the downstream application receives the transaction. |
| Access | The user can sign in; the expected application role is available; no inappropriate access was granted. |
| Order entry | The order can be placed; required fields behave correctly; the order reaches the expected downstream system. |
| Configuration | The corrected configuration appears as expected; the affected workflow behaves correctly; no unintended impact is observed. |

Resolving records three history events together (resolution documented, validation completed, resolved) in
one transaction: either all of them are saved, or none.

### Why validation is required before resolution

In clinical systems a change that *should* fix a problem is not the same as a problem that *is* fixed. A
corrected provider cross-reference does not help until the held result messages are resent and accepted. A
corrected laboratory result is not corrected for the clinician until the EHR shows it. A
security-role change is not done until the user can actually sign in and sees only what they should. A
display-rule correction may fix one form and break another. Results, orders and documentation that clinicians
rely on are downstream of these systems, so an unverified "fix" can leave a patient-care risk in place while
the ticket says otherwise.

Requiring the validation to be written down makes the check part of the work rather than an afterthought,
and leaves evidence a reviewer, auditor or the next analyst can read.

## 6. Closure, and why Resolved and Closed are separate

**Resolved** means the analyst has fixed and validated the problem. **Closed** means someone has reviewed
that resolution and the ticket is finished. Keeping them apart:

- gives a review step, where the resolution and validation can be checked before the record is final;
- leaves time to confirm the fix holds in day-to-day use (for example, through the next result cycle or
  shift) before closing;
- keeps an honest picture of the queue: resolved-but-not-closed tickets are visible as "awaiting closure".

Closing requires a closure note. A closed ticket is read-only: the database refuses any further change, and
a recurrence is reported as a new ticket.

Technical validation and operational recovery are also different. A corrected interface proves results can
flow again; the department is recovered only when the backlog is released, results entered by hand during
downtime are reconciled, and staff have stopped the workaround. The guided incidents in the recruiter demo
show this: the department's state moves from active disruption to restored, and the ticket closes only after
the department confirms it.

## Audit history

Every action adds an entry to the ticket's activity history: who did it (name, role, and the signed-in
account), when, and the before/after values. The history is append-only. Database triggers refuse to update
or delete history, notes or escalations, refuse changes to a ticket's intake details, refuse rewriting a
documented resolution, and refuse any change to a closed ticket.

## Concurrency: two analysts, one ticket

Every form submits the latest history entry the analyst saw. If someone else has changed the ticket since, the
change is refused (HTTP 409) and the analyst is told what changed; what they typed is kept. Two analysts
therefore cannot silently overwrite each other's work.

## What requesters see

Requesters follow their own tickets in a simplified view: the status with a plain-language explanation, a
progress bar, the assigned analyst, and progress updates such as "Assigned to Rutendo Moyo" or "Status changed
from Open to In Progress". Internal investigation notes, escalation details and the reasons analysts record
are not shown to requesters, and the API does not send them.
