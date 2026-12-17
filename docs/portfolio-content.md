# ResolveDesk: portfolio and recruiter content

Approved recruiter-facing copy for ResolveDesk by ProbeSyQ, in one place, for the healthcare technology
portfolio, LinkedIn, the resume and interviews. It summarizes the technical documentation; it does not
replace it. The sources of truth are the [README](../README.md), [architecture](architecture.md),
[support workflow](support-workflow.md), [security](security.md) and [recruiter demo](recruiter-demo.md)
documents. Every statement here describes functionality that exists in this repository.

- **Live demo:** https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/
- **Source code:** https://github.com/chinorumbam2000-ux/resolvedesk-by-probesyq

## Core message

ResolveDesk by ProbeSyQ is a healthcare application-support and issue-resolution platform designed around
realistic EHR, LIS, clinical application and interoperability-support workflows. It demonstrates the complete
lifecycle of a healthcare support incident:

**Report → Triage → Assign → Investigate → Escalate → Corrective Action → Validate → Resolve → Close**

Present it as a functional, standalone ProbeSyQ application with a working full-stack implementation,
demonstrated publicly with synthetic data. Not as a coding exercise, a generic ticketing system or a clone of
a commercial service-desk product.

**Wording to avoid:** "production-ready", "enterprise-grade", "HIPAA compliant", "Epic-certified", or any
vendor certification. ResolveDesk tracks and documents HL7/interface incidents; it is not an interface engine.

---

## Project card

> ### ResolveDesk by ProbeSyQ
> **Healthcare Application Support & Issue Resolution Platform**
>
> A working platform for EHR, LIS and clinical application support, built around realistic healthcare
> incidents. It takes an issue through triage, investigation and escalation to a documented root cause,
> validation and closure.
>
> **[Try Live Demo](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)** ·
> **[View Source Code](https://github.com/chinorumbam2000-ux/resolvedesk-by-probesyq)**

## Short description (portfolio homepage, about 50 words)

ResolveDesk by ProbeSyQ is a healthcare application-support platform built around realistic EHR, LIS and
interface incidents. It takes an issue from report through triage, troubleshooting and escalation to a
documented root cause, corrective action and validation before resolution and closure. It is a working
full-stack application, demonstrated publicly with synthetic data.

## Detailed description (project page, about 170 words)

Healthcare application teams support systems where a failure reaches patient care: a laboratory result that
never arrives in the EHR, imaging orders that stop crossing an interface, a hospitalist who cannot sign notes.
Resolving these well means recording the clinical impact, investigating methodically, involving the right
team and proving the fix worked before calling the issue done.

ResolveDesk was built to model that work. Staff report an issue with its patient-care impact and workaround.
Analysts triage, assign and investigate it, escalate to the Interface, Infrastructure or Vendor Support team
when needed, and resolve it only after documenting the root cause, corrective action and validation. A
resolved ticket is reviewed before it is closed.

The 24 scenarios are realistic and synthetic. About 60% involve laboratory systems: analyzer and middleware
failures, auto-verification, reference ranges, corrected results, critical-result alerts, units and LOINC
mapping, turnaround time and failed HL7 result delivery. The rest cover pharmacy, radiology, registration,
documentation and access.

It is a working full-stack application: React and TypeScript, a Fastify API and PostgreSQL, with
authentication, role-based access, an audit history and protection against conflicting updates. A public
demo runs the same interface on synthetic data.

---

## Portfolio page structure

### 1. Hero

**ResolveDesk by ProbeSyQ**
Healthcare Application Support & Issue Resolution Platform

Use the short description above, then the two buttons: **Try Live Demo** and **View Source Code**.

### 2. Screenshot

One strong image: [`02-analyst-dashboard.png`](screenshots/02-analyst-dashboard.png) (the support operations
overview) or [`04-ticket-detail-ehr-lis.png`](screenshots/04-ticket-detail-ehr-lis.png) (the laboratory result
incident). Further images: see [Recommended screenshots](#recommended-screenshots).

### 3. What ResolveDesk demonstrates

- **EHR and LIS application support:** triage, assignment with visible analyst workload, priority management
  and structured troubleshooting notes.
- **Healthcare workflow awareness:** every ticket records the department, scope of impact, patient-care impact
  and the workaround or downtime procedure in use.
- **Interoperability support:** HL7 and interface incidents such as failed ORU result delivery, interface
  queue review, escalation to the Interface Team and confirmation that results reached the EHR.
- **Laboratory systems support:** analyzer-to-middleware-to-LIS failures and downtime reconciliation,
  auto-verification, reference ranges, corrected results that did not reach the EHR, critical-result alerts,
  unit and LOINC mapping, and turnaround time analyzed stage by stage.
- **Root cause and validation discipline:** a ticket cannot be resolved without a root cause, corrective
  action and the validation performed; closure is a separate review step.
- **Application operations concepts:** sign-in with server-side sessions, role-based access enforced by the
  API, an append-only audit history, PostgreSQL persistence and protection against conflicting updates.

### 4. Example support scenario: laboratory result not appearing in the EHR

One of the guided incidents in the live demo is built on this synthetic case (INC-1001):

1. **Reported:** an ED charge nurse cannot see a complete blood count in the EHR for a patient being evaluated
   for possible sepsis. Patient-care impact: yes. Workaround: the laboratory reads results by phone with
   read-back.
2. **Triaged and assigned** to an interface analyst at High priority.
3. **LIS result confirmed:** the result is final in the laboratory system.
4. **Interface problem identified:** the outbound HL7 ORU result message is in Failed status in the interface
   queue; the EHR rejected it with "Ordering provider not found."
5. **Root cause:** the ordering provider's identifier changed during re-credentialing, but the LIS-to-EHR
   provider cross-reference still held the old one. Three more results for the same provider had failed.
6. **Corrective action:** the cross-reference was updated and all four messages resubmitted and accepted.
7. **Validation:** the results display correctly in the EHR, the ED nurse confirmed visibility, and the error
   queue is empty.
8. **Resolved, then closed** after a post-resolution review with credentialing.

INC-1001 itself did not need an escalation. The flagship guided incident, INC-1015, does: hematology results
held in the middleware after a vendor update are escalated to Vendor Support while the analyst keeps the
ticket, protects the results entered by hand during downtime, and confirms the department's recovery before
closing.

### 5. How it works

```text
Create → Triage → Assign → Investigate → Escalate (when needed) → Corrective Action → Validate → Resolve → Close
```

Statuses: New, Open, In Progress, Pending, Escalated, Resolved, Closed. Every status or priority change needs
a reason, and every action is recorded in the ticket's audit history.

### 6. Technical architecture

```text
React + TypeScript (browser)
        ↓  JSON API, same origin, session cookie
Fastify API: session check → permission check → shared workflow rules
        ↓  one transaction per change
PostgreSQL
```

Authentication with server-side sessions, role-based access control enforced on every API request, an
append-only audit history (enforced by the database), and optimistic concurrency so two analysts cannot
silently overwrite each other. Details: [architecture.md](architecture.md).

### 7. Responsible healthcare data use

- Every scenario, patient situation, staff member and facility is synthetic.
- No real patient information is used, and the support workflow does not need any: tickets describe what a
  system did, not who the patient was.
- The intake form has no patient fields, shows a data-minimization warning, and refuses free text containing
  obvious patient identifiers (labelled MRNs or dates of birth, SSN-formatted numbers, labelled patient
  names).
- The public demo contains no backend, database or secrets.
- ResolveDesk is not represented as HIPAA compliant, certified, or production clinical software.

### 8. Live demo

The public recruiter demo is a static, synthetic-data build on GitHub Pages, for immediate access with no
account. Choose a role and explore; changes last only for the browser session. The GitHub repository
contains the complete full-stack implementation: API, PostgreSQL schema, authentication, sessions,
role-based access and tests.

---

## Recommended screenshots

Five of the ten captures in [`docs/screenshots/`](screenshots/README.md), in this order:

| # | Screenshot | What it shows a recruiter |
| --- | --- | --- |
| 1 | [Analyst dashboard](screenshots/02-analyst-dashboard.png) | A support operation at a glance: open, new, in-progress, critical/high and resolved work, average resolution time and the most recent tickets. |
| 2 | [Ticket queue](screenshots/03-ticket-queue.png) | Triage: priority and status badges, assignment, search and filters across EHR, LIS, interface and departmental systems. |
| 3 | [Laboratory result ticket](screenshots/04-ticket-detail-ehr-lis.png) | Healthcare support knowledge: a CBC result missing from the EHR, tracked against the outbound ORU^R01 results interface; a guided incident can be started from the ticket. |
| 4 | [Interface Team escalation](screenshots/06-interface-escalation.png) | Troubleshooting and collaboration: investigation notes from the LIS to EHR filing, and an escalation with reason, notes and change reference. |
| 5 | [Root cause, resolution and validation](screenshots/07-resolution-validation.png) | Support discipline: documented root cause, corrective action, validation and closure review, beside the investigation. |

For a single image, use #1 or #3.

## Guided demo path

**Short instruction (for the portfolio page or a message):**
Recommended demo: select **Application Analyst** → **Try a guided incident** → start INC-1015, the
hematology results held in the middleware.

**Full path (about five minutes):**

1. Open the live demo and choose **Application Analyst**.
2. Look over the **dashboard**.
3. Select **Try a guided incident**, then **Start** on INC-1015 (Hematology · Analyzer → Middleware → LIS).
4. Follow the evidence: check the analyzers, the LIS, the middleware queue and the change log, then record
   the findings as an investigation note.
5. Escalate to Vendor Support with a hand-off note, record the vendor's response and resume the investigation.
6. Record the corrective action, resolve with root cause and validation, confirm with Hematology that the
   workflow is back, and close the ticket. Watch **Clinical & Operational Impact** change at each stage.
7. Read the case summary, or start another of the six incidents from **All guided incidents**.

---

## Technology line

React · TypeScript · Fastify · PostgreSQL · REST API · RBAC · Server-side Sessions · Docker · GitHub Pages

## Verified outcomes

- The complete support lifecycle is implemented and enforced by the server: seven statuses, reasons for every
  status and priority change, escalation and return, validation required before resolution, and a separate
  closure review.
- Three role-specific experiences: Requester, Application Analyst and Support Administrator.
- 24 synthetic scenarios across 10 categories, including Interface / HL7, LIS, EHR Application, Patient
  Identity and Access / Security, with six synthetic analysts.
- Shared PostgreSQL persistence with one transaction per change and an append-only audit history enforced by
  database triggers.
- Server-side authorization on every API request, with sessions in HttpOnly cookies and scrypt password
  hashing.
- Optimistic concurrency: a change based on an outdated view of a ticket is refused with an explanation.
- Over 900 automated tests (775 unit tests and 172 PostgreSQL integration tests) in the repository.
- A static recruiter demo with six guided laboratory incidents, deployed by GitHub Actions on every push at
  no hosting cost.

## Positioning alongside Signal by ProbeSyQ

The two projects show different skills, so the portfolio should present them side by side, not as rivals:

- **Signal by ProbeSyQ:** healthcare interoperability, outbreak intelligence, public-health analytics and
  standards-based health data.
- **ResolveDesk by ProbeSyQ:** healthcare application support: EHR and LIS workflows, troubleshooting,
  escalation, root cause, validation and application operations.

One line for the portfolio: *Signal shows how health data moves and what it reveals; ResolveDesk shows how the
systems that carry it are supported when something goes wrong.* ResolveDesk may later act as a support layer
for other ProbeSyQ products, but no integration exists today.

---

## Resume entry

**ResolveDesk by ProbeSyQ: Healthcare Application Support Platform** (personal project; live demo and source
on GitHub)

- Designed and built a full-stack healthcare application-support platform modeling EHR, LIS and HL7 interface
  incident workflows, from intake with patient-care impact through triage, escalation, root-cause
  documentation, validation and closure.
- Encoded support discipline as server-enforced workflow rules: validation required before resolution, a
  separate closure review, reasons for every status and priority change, and an append-only audit history.
- Implemented with React/TypeScript, a Fastify API and PostgreSQL, including server-side sessions, role-based
  access control, transactional updates and concurrency protection; covered by 900+ automated tests and
  published as a synthetic-data demo on GitHub Pages.

## LinkedIn (Projects or Featured)

**Project name:** ResolveDesk by ProbeSyQ

**Description (about 100 words):**
ResolveDesk is a healthcare application-support platform I designed and built around realistic EHR, LIS and
interface incidents. It follows an issue the way an application analyst would: report with patient-care
impact, triage and assignment, investigation, escalation to the Interface or Infrastructure team, then a
documented root cause, corrective action and validation before resolution and closure. Six guided
incidents let a visitor work laboratory cases from the first evidence to the department's restored workflow. It is a
working full-stack application (React, TypeScript, Fastify, PostgreSQL) with role-based access and an audit
history, demonstrated with synthetic data only.

**Link:** https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/

**Skills:** EHR Support · LIS · Clinical Applications · Healthcare IT · HL7 · Healthcare Interoperability ·
Application Support · Root Cause Analysis · PostgreSQL · TypeScript

---

## 30-second explanation: "Tell me about ResolveDesk"

"ResolveDesk is a healthcare application-support platform I built to show how I'd handle EHR and LIS issues.
Take a lab result that doesn't show up in the EHR. You confirm it's final in the LIS, find the failed result
message in the interface queue, fix the cause, and then prove the result now displays before you close the
ticket. ResolveDesk walks through exactly that: impact, triage, investigation, escalation, root cause,
validation and closure. It's a working full-stack app, and there's a public demo with synthetic data."

## Two-minute explanation (technical interviews)

"In healthcare application support, a ticket is often a patient-care problem: a result that doesn't reach
the chart, orders that stop crossing an interface. The hard part isn't logging the issue. It's working it in a
disciplined way: understanding the clinical impact, investigating systematically, getting the right team
involved, and proving the fix before closing it. I built ResolveDesk to model that.

A requester reports an issue with its department, scope, patient-care impact and workaround. An analyst
triages and assigns it, records troubleshooting notes, and can escalate to the Interface, Infrastructure or
Vendor team and resume when they respond. One example is a CBC that didn't appear in the EHR. The
result was final in the LIS, the outbound ORU message had failed because a provider identifier changed
during re-credentialing, the cross-reference was fixed, the messages were resubmitted, and display was
validated with the ED.

Two design decisions matter most. First, a ticket can't be resolved without a root cause, corrective action
and validation, because 'fixed' isn't the same as 'verified'. Resolved and Closed are separate, so there's a
review step. Second, the server enforces everything: React in front of a Fastify API, PostgreSQL behind it,
one transaction per change, and role-based permissions checked on every request, not just hidden in the UI.
If two analysts work the same ticket, the second change is refused with an explanation instead of silently
overwriting the first. The audit history is append-only, enforced by the database.

The public demo runs the same interface on synthetic data in the browser, so anyone can try it without an
account. What I took from it: support quality depends on structure, not just tooling. Impact, evidence and
validation have to be part of the workflow, or they get skipped."

## Technical interview talking points

**Why did you build ResolveDesk?**
To show practical healthcare application-support thinking in something that works: how an EHR or LIS issue is
reported, worked, escalated and closed with evidence. Generic ticketing tools don't capture patient-care
impact, interface troubleshooting or validation; this does.

**Why separate Resolved from Closed?**
Resolved means the analyst has fixed the issue and documented why and how. Closed means someone reviewed it,
often after confirming with the department that the problem hasn't come back. Closed tickets are read-only,
so the record can't drift afterwards.

**Why require validation before resolution?**
In clinical systems a change can look right and still be wrong: a result can arrive with the wrong units or
reference range. Requiring the validation performed (what was checked, by whom) makes verification part of
the workflow instead of an afterthought.

**Why use PostgreSQL?**
Support work is shared: several analysts, tabs and devices need one source of truth. PostgreSQL gives
transactions (a resolution and its audit events are saved together or not at all), constraints, a sequence
for incident numbers, and database triggers that make the audit history append-only.

**How do you prevent conflicting analyst updates?**
Optimistic concurrency. Every change says which version of the ticket the analyst was looking at. If the
ticket has changed since, the API refuses the change and explains what happened, so nobody silently
overwrites a colleague's escalation or resolution. The write itself also checks the row's version inside the
transaction.

**How is access controlled?**
Sign-in creates a server-side session in an HttpOnly cookie, and passwords are hashed with scrypt. One shared
permission table defines what Requesters, Analysts and Administrators may do. The API checks it on every
request; the UI only hides what the role can't use. Requesters see only their own tickets, through a
reduced view.

**Why does the public demo not use the live backend?**
So anyone can try it instantly, at no cost, with no shared credentials and no shared data to clean up. The
demo is a separate static build: the same pages and the same workflow and permission rules, with an
in-memory synthetic store in place of the API. The full stack is in the repository and runs locally.

**Does ResolveDesk process HL7?**
No. ResolveDesk manages and documents support incidents that involve HL7 and interface workflows, such as a
failed ORU result message or an interface queue backlog. It is not an interface engine and does not receive,
parse or route HL7 messages itself.
