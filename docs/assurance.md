# Functional assurance

How ResolveDesk's workflow, dashboard, access control and records are checked against something other than the code that
implements them, what was found, and what these checks do not show.

They are automated checks on synthetic data, written by the author of the application. They are **not** clinical validation, a
security audit, a certification or a statement of production readiness.

## Results of the last recorded run, version 0.10.0

| Check | Result |
| --- | --- |
| Unit tests | 1,003 passed |
| Database, API and security tests | 265 passed |
| Requests to the API and PostgreSQL compared with the reference model | 4,402, 0 differences |
| Requests to the public workspace compared with the reference model | 23,644, 0 differences |
| Sets of tickets for which every dashboard figure was recalculated | 413, 0 differences |
| Deliberately introduced faults caught | 22 of 22 |

These figures come from [assurance-summary.json](assurance-summary.json), which the checks generate. A test fails if the
rules change without a new run.

## Method

**A written contract.** Every status, permitted and prohibited change of status, role, required field and audit rule is
written down in a form that programs can read. If the application and the contract disagree, a test fails.

**A reference model.** A separate program answers one question from the contract alone: given this ticket and this request,
what must happen? It shares no code with the application. The same requests are sent to the model and to the real system,
and after every one the answer, the whole ticket and the audit rules are compared. This is done for:

- the API with its PostgreSQL database, over 167 tickets;
- the public workspace, over 1,007 tickets.

The runs cover every action, by every role, in every status, and long random sequences that include mistakes, repeated
requests, outdated forms and people without permission. A run fails if it did not reach every part of the contract.

**Dashboard and knowledge.** Every dashboard figure is recalculated in a different way for 413 sets of tickets, including ties,
exact age boundaries and missing times. The knowledge library is compared on 300 sets.

**Can the checks fail?** 22 faults were planted one at a time, such as a skipped recovery or a limit that is off by one.
The checks caught 22 of them. The author chose them, so this shows that the checks work, not that they would catch every fault.

**Access and records.** Tests confirm that each role is refused what it may not do, that ended or altered sessions are
refused, that failed changes leave nothing behind, and that the database itself refuses to alter history.

**Browsers.** The simulations, ticket life cycle, dashboard links and both builds were checked in Chromium, Firefox and WebKit, with no
accessibility violation found by axe against WCAG 2.2 A and AA. In WebKit, the full application was checked over HTTPS.

## Defects found and corrected

| Area | Defect corrected |
| --- | --- |
| Input handling | Some invalid text caused a server error instead of a refusal |
| Error responses | Some malformed addresses were answered without the usual security headers |
| Keyboard use | In Safari's engine, focus was lost after a dialog opened with the mouse |
| Synthetic incidents | Four had an impossible time, a wrong count or a wrong HL7 event |

The comparisons with the reference model found no difference in the workflow, the dashboard or the knowledge library.

## Limits

- **Same author.** The model and the application were written by the same person. The model finds mistakes and
  inconsistencies. It cannot find a requirement that both misunderstand. No outside organization has audited either.
- **Samples.** Random sequences do not prove every possible order of requests.
- **Clinical content.** No clinician or laboratory professional has reviewed the incidents. Reference ranges, critical
  values, downtime work and every statement of clinical impact need expert review.
- **Not tested:** load, long-term operation, recovery from backup in production, screen readers, real phones and tablets, and
  Safari on macOS or iOS.
- **Security.** No penetration test or independent security assessment has been made.
- **Patient identifiers.** The check on text catches obvious mistakes. It is not a detector of protected health information.
- **Separation of duties.** One analyst can resolve, record recovery and close the same ticket. Each step is recorded.
