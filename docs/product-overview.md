# Product overview

ResolveDesk by ProbeSyQ takes a disruption in an EHR, laboratory information system (LIS) or interface from its clinical
impact, through an investigation based on evidence, to a confirmed cause, a validated fix and a department that has
recovered. Closed incidents become searchable knowledge for the next one.

## Healthcare problems addressed

| Common gap in a general help desk | In ResolveDesk |
| --- | --- |
| Clinical impact is optional or free text | A required answer about patient care, with scope and downtime procedure |
| "Fixed" is a status anyone can choose | A confirmed cause, corrective action and validation are required first |
| The ticket closes when the system is back | Closure waits for the department's own recovery, where it was affected |
| A failed fix overwrites the record | The failed attempt is archived and the work resumes |
| Lessons stay in closed tickets | Causes, fixes and validation are searchable, and offered during similar incidents |

## The life of an incident

1. **Report.** Department, application, scope, effect on patient care and any downtime procedure.
2. **Investigate.** Notes that cannot be altered, a suspected cause marked as unconfirmed, and a structured hand-off when
   another team owns the failing part.
3. **Resolve.** A confirmed cause with its evidence, the corrective action, and an outcome for each technical check.
4. **Recover.** Where patient care or a whole department was affected, the department's recovery is recorded.
5. **Close.** After a review. If the fix did not hold, the ticket returns to investigation and the attempt is kept.
6. **Learn.** The closed incident joins the knowledge library, with any recommendation to prevent it happening again.

![Technical validation, department recovery and closure of one incident](screenshots/04-validation-and-recovery.png)

## Incident simulations

Six synthetic laboratory incidents can be worked from the first evidence to the department's recovery. The path between systems
shows only what the checks have established so far.

| Incident | Path |
| --- | --- |
| INC-1015: hematology results held after a middleware update | Analyzer → Middleware → LIS |
| INC-1001: CBC results missing from the EHR | LIS → Interface engine → EHR |
| INC-1003: corrected results not reaching the EHR | LIS → Interface engine → EHR |
| INC-1006: a new test that clinics cannot order | EHR order catalog → Order interface → LIS |
| INC-1020: critical results not raising alerts | LIS → Result message → EHR alert rule |
| INC-1014: a culture shown as preliminary after it was final | LIS → Interface engine → EHR |

![The affected system path, from the analyzer to the LIS](screenshots/03-system-path.png)

The simulations exist only in the public workspace. Their systems and evidence are fictional, and their scenarios have not
had independent clinical review.

## What ResolveDesk does not do

It records and guides support work. It does not repair systems, process HL7 messages, diagnose causes or make clinical
decisions, and there is no operational data to show that it reduces incidents or downtime.
