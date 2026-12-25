# ResolveDesk by ProbeSyQ™

ResolveDesk by ProbeSyQ is a healthcare application-support and incident-resolution platform designed to manage
clinical information system disruptions through evidence-based investigation, corrective action, technical
validation, operational recovery and knowledge retention.

**[Open the public workspace](https://chinorumbam2000-ux.github.io/resolvedesk-by-probesyq/)** · synthetic data, no
account, payment or installation needed

To see a full incident, choose **Application Analyst**, then **Incident Simulations**.

![The operational dashboard: unresolved tickets, what needs attention first, and departmental impact](docs/screenshots/01-dashboard.png)

> **Version 0.10.0.** ResolveDesk uses synthetic data only. It is not clinically validated, not represented as HIPAA
> compliant, not connected to any live clinical system and not ready for unrestricted production use.

This repository holds the built public workspace and its documentation. The source code of the full application is
maintained privately.

## The problem

When a laboratory result does not reach the chart, or orders stop crossing an interface, the technical fault is only
part of the disruption. Departments switch to downtime procedures, results are phoned or entered by hand, and a backlog
builds. A ticket marked "fixed" can still hide an unproven cause, an unchecked result or a department that has not
recovered. ResolveDesk makes each of those a recorded step.

## What it does

| Capability | How it works |
| --- | --- |
| **Clinical intake** | Records the application, department, scope, patient-care impact and downtime procedure. There are no patient fields, and obvious patient identifiers are refused. |
| **Clinical systems investigation** | Append-only notes, a suspected cause marked as unconfirmed, and escalation with a structured hand-off to six kinds of team. |
| **Root-cause confirmation** | A ticket cannot be resolved without a cause and the evidence that confirmed it. |
| **Corrective action and technical validation** | An outcome for each check that suits the incident, such as acknowledgements, displayed results and reconciliation. |
| **Departmental recovery** | Where patient care or a whole department was affected, closure waits until the department's recovery is recorded. |
| **Return to investigation** | A fix that did not hold goes back to work. The failed attempt is archived unaltered. |
| **Operational dashboard** | Unresolved work, age, departmental impact and recovery outstanding. Every figure links to the tickets it counts. |
| **Knowledge management** | Closed incidents become searchable causes, fixes and validation, and similar ones appear during an investigation. |

![An investigation of an interrupted hematology result feed, with the evidence from each system](docs/screenshots/02-investigation.png)

## Functional assurance

The full application and the public workspace are compared with a **reference model**: a separate implementation of the
documented workflow that shares no code with either. In the last recorded run:

| Check | Result |
| --- | --- |
| Unit tests | 1,003 passed |
| Database, API and security tests | 265 passed |
| Requests to the API and PostgreSQL compared with the reference model | 4,402, 0 differences |
| Requests to the public workspace compared with the reference model | 23,644, 0 differences |
| Sets of tickets for which every dashboard figure was recalculated | 413, 0 differences |
| Deliberately introduced faults caught | 22 of 22 |

The same author wrote the application and the model, and no outside organization has audited them. These are automated
checks on synthetic data, not clinical validation, a security audit or a certification. The method and its limits are in
[Functional assurance](docs/assurance.md).

## Documentation

| Document | Contents |
| --- | --- |
| [Product overview](docs/product-overview.md) | The healthcare problems addressed, capabilities and the six simulations |
| [Architecture](docs/architecture.md) | How the full application and the public workspace are built, and the technology stack |
| [Functional assurance](docs/assurance.md) | What was checked, the results, defects found and limits |
| [Public workspace](docs/public-workspace.md) | Roles, a suggested path and how your data is treated |
| [Screenshots](docs/screenshots/README.md) | The main screens |

## Limitations

- **Integration:** ResolveDesk records support work. It is not an interface engine, does not send, receive or process HL7
  or FHIR messages, and is not affiliated with any EHR or LIS vendor.
- **Identity:** the full application has no single sign-on, multi-factor authentication, password reset or account
  management.
- **Scope:** no notifications, attachments, service-level tracking or separation between customer organizations.
- **Clinical content:** no clinician or laboratory professional has reviewed the incidents.
- **Security and operations:** no independent security assessment or load test has been made, and backup and recovery have been
  rehearsed only on development copies.
- **Deployment:** the full application is not publicly deployed. The public workspace shows its workflow, not its server.

Every person, ticket, facility and reference number is fictional. Do not enter real patient or staff information.

## Copyright and third-party components

Copyright © 2026 Munyaradzi Chinorumba. All rights reserved.
ResolveDesk by ProbeSyQ™ is a ProbeSyQ-branded product.

The copyright notice covers original material only. Third-party components remain the property of their owners and under
their own licenses, reproduced in [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt). No open-source license is granted for
ResolveDesk.
