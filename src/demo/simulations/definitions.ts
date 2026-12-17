import type { EscalationDestination } from '../../types/ticket';

/**
 * Guided support simulations for the recruiter demo.
 *
 * Each simulation replays one seeded ticket from an early point in its own
 * history. The visitor works it with ordinary ResolveDesk actions (status,
 * notes, escalation, resume, resolve, close); the simulation adds only what
 * the ticket itself cannot hold: evidence revealed one check at a time, the
 * affected department's current state, and the department's confirmation
 * that its workflow has recovered.
 *
 * ResolveDesk records and manages the support work. The analyzers,
 * middleware, LIS, interface engine and EHR named here are separate,
 * fictional systems: corrections in them are made by the team that owns them
 * and recorded in the ticket. All content is synthetic.
 */

/** One finding: the check the analyst chooses, where the fact comes from, the fact, and what it means. */
export interface EvidenceItem {
  /** The button that reveals it, e.g. "Check the middleware queue". */
  action: string;
  /** Where the finding comes from, e.g. "Middleware". */
  source: string;
  finding: string;
  /** Plain-language interpretation: what this tells the analyst. */
  meaning: string;
}

export const IMPACT_STATES = ['active', 'stabilized', 'recovering', 'restored'] as const;
export type ImpactState = (typeof IMPACT_STATES)[number];

export const IMPACT_STATE_LABELS: Record<ImpactState, string> = {
  active: 'Active disruption',
  stabilized: 'Stabilized by workaround',
  recovering: 'Recovering',
  restored: 'Restored',
};

export interface ImpactStage {
  /** What the department is experiencing now. */
  disruption: string;
  /** Work waiting, delayed or done by hand. */
  backlog: string;
}

export interface SimulationDefinition {
  ticketId: string;
  title: string;
  department: string;
  /** The systems involved, in the order data passes through them. */
  systems: readonly string[];
  /** The skill the simulation demonstrates (shown on the selector). */
  focus: string;
  /** How many of the ticket's seed steps the replay keeps (the starting point). */
  startAfterSteps: number;
  impact: {
    /** The departmental workflow that is disrupted. */
    workflow: string;
    workaround: string;
    stages: Record<ImpactState, ImpactStage>;
  };
  /** Diagnostic checks, revealed in order. */
  evidence: readonly EvidenceItem[];
  /** What a good findings note covers. */
  findingsHint: string;
  /** Present when the case needs another team. */
  escalation?: {
    destination: EscalationDestination;
    why: string;
    handoff: string;
    ownership: string;
  };
  /** Why no other team is needed, when there is no escalation. */
  noEscalation?: string;
  /** The correction made in the owning system: the escalated team's response, or the confirmed change. */
  correction: EvidenceItem;
  /** What a good corrective-action note covers. */
  correctionHint: string;
  /** What good validation shows (technical behavior restored). */
  validationHint: string;
  /** The department's confirmation that its workflow has recovered. */
  recovery: EvidenceItem;
  /** Reference summary shown on completion. */
  reference: { rootCause: string; correctiveAction: string; validation: string };
}

export const SIMULATIONS: readonly SimulationDefinition[] = [
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1015',
    title: 'Hematology results not reaching the LIS',
    department: 'Hematology',
    systems: ['Analyzer', 'Middleware', 'LIS'],
    focus: 'Interface troubleshooting, vendor escalation and workflow recovery',
    startAfterSteps: 2,
    impact: {
      workflow: 'CBC verification and release to clinicians',
      workaround: 'Hematology downtime procedure: STAT CBCs entered by hand from analyzer printouts and double-checked',
      stages: {
        active: {
          disruption: 'Completed CBCs are not reaching the LIS, so technologists cannot verify and release them. ED and ICU are waiting on STAT CBCs.',
          backlog: '8 CBC results waiting',
        },
        stabilized: {
          disruption: 'STAT CBCs are being entered by hand under the downtime procedure. Routine CBCs are held, and staff workload is rising.',
          backlog: '18 CBC results waiting, still rising',
        },
        recovering: {
          disruption: 'Queued results are being released to the LIS in a controlled order. Held STAT results are compared with the manual entries first.',
          backlog: '6 results left in the queue',
        },
        restored: {
          disruption: 'Hematology backlog cleared. New CBC results reach the LIS automatically and the downtime procedure has ended.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the analyzers',
        source: 'Analyzer',
        finding: "Both hematology analyzers show tonight's CBC runs as complete and 'sent to middleware'. Quality control passed.",
        meaning: 'Testing is working and results are leaving the analyzers, so the break is further along the path.',
      },
      {
        action: 'Check the LIS',
        source: 'LIS',
        finding: 'No CBC results have arrived in the LIS pending-verification list since 02:12. Chemistry results from other analyzers are arriving normally.',
        meaning: 'The LIS is up and receiving other work. Only the hematology path is affected: look between the analyzers and the LIS.',
      },
      {
        action: 'Check the middleware queue',
        source: 'Middleware',
        finding: "The middleware has received 142 CBC results since 02:12, all with status 'Pending host send'. Its connection to the LIS shows 'Connection refused'.",
        meaning:
          'Middleware is the software between the analyzers and the LIS. It is holding every result because it cannot connect to the LIS. Both analyzers are affected, so look for a common middleware change rather than an analyzer fault.',
      },
      {
        action: 'Compare the timing with recent changes',
        source: 'Change log',
        finding: 'A middleware software update was installed at 02:00 in the scheduled maintenance window. Results stopped at 02:12, the first run after the restart.',
        meaning: 'The failure began straight after the update. The middleware is vendor-managed, so its settings need the vendor.',
      },
    ],
    findingsHint: 'Where the failure is (between the middleware and the LIS), what you checked, and what is still working.',
    escalation: {
      destination: 'Vendor Support',
      why: 'The middleware is vendor-managed software, and the evidence points to a change made by its update. The vendor can compare its settings before and after the update.',
      handoff:
        "Analyzers sending normally; middleware holding 142 results with 'Connection refused' to the LIS; failure started 12 minutes after the 02:00 update; LIS receiving other analyzers normally.",
      ownership: 'You keep the ticket: keep Hematology informed, protect the results entered by hand during downtime, and validate before resolving.',
    },
    correction: {
      action: "Record Vendor Support's response",
      source: 'Vendor Support',
      finding:
        "The update had replaced the middleware's LIS connection settings with vendor defaults. With the vendor on the phone, the settings were restored from the pre-update backup and one test result reached the LIS. Results for the 21 accessions entered by hand are held in the middleware for comparison.",
      meaning: 'The connection is restored. Resume the investigation to release the backlog safely and validate.',
    },
    correctionHint: 'What the vendor changed, how the queued results were released, and how the results entered by hand were protected from duplication.',
    validationHint: 'A test result reached the LIS with the expected test codes, values and flags, and no accession has two result versions.',
    recovery: {
      action: 'Check with Hematology',
      source: 'Hematology',
      finding:
        "The middleware queue is empty and all queued results are in the LIS. The 21 STAT results entered by hand matched the analyzer results, so no duplicates were filed. New CBCs reach the LIS within a minute, and the night lead has ended the downtime procedure.",
      meaning: "The department's normal workflow is back, not only the connection.",
    },
    reference: {
      rootCause: "The 02:00 middleware update replaced its LIS connection settings with vendor defaults, so results queued in the middleware.",
      correctiveAction: 'Vendor Support restored the settings from the pre-update backup; the queue was released after the downtime results were compared.',
      validation: 'Control and test specimens reached the LIS with matching values and flags; no duplicate results.',
    },
  },
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1001',
    title: 'CBC results not appearing in the EHR',
    department: 'Emergency Department',
    systems: ['LIS', 'Interface engine', 'EHR'],
    focus: 'Upstream and downstream isolation of a result-delivery failure',
    startAfterSteps: 2,
    impact: {
      workflow: 'ED clinicians viewing laboratory results in the EHR',
      workaround: 'Laboratory reading results to the ED by phone with read-back',
      stages: {
        active: {
          disruption: 'An ED provider cannot see a verified CBC in the EHR while assessing a patient for possible sepsis.',
          backlog: '1 result missing from the EHR',
        },
        stabilized: {
          disruption: 'The laboratory is reading results to the ED by phone with read-back, which ties up a technologist and slows decisions.',
          backlog: '4 results missing for the same provider',
        },
        recovering: {
          disruption: 'The failed results have been resubmitted to the EHR.',
          backlog: '4 results resubmitted, awaiting confirmation',
        },
        restored: {
          disruption: 'The ED sees results in the EHR again and the laboratory has stopped phoning them.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the result in the LIS',
        source: 'LIS',
        finding: 'Accession 26-HEM-041873: the CBC is Final, verified at 08:41, and marked as sent.',
        meaning: 'The laboratory has finished its part and the result left the LIS, so look downstream: the interface and the EHR.',
      },
      {
        action: 'Check the interface engine',
        source: 'Interface engine',
        finding: "The outbound result message (HL7 ORU) for this CBC is in Failed status. The EHR replied with an application error (MSA-1 = AE): 'Ordering provider not found.'",
        meaning: 'The interface engine carries results from the LIS to the EHR. The EHR received this message and rejected it, so this is a data problem, not an outage.',
      },
      {
        action: 'Compare with other results',
        source: 'Interface engine',
        finding: 'Results for other providers are flowing normally. Three more results for the same ordering provider failed with the same error since yesterday.',
        meaning: "Only one provider is affected, which points to that provider's identifier rather than the whole interface.",
      },
      {
        action: 'Check the provider cross-reference',
        source: 'Provider master',
        finding: "The provider's identifier changed during re-credentialing on 11/17. The LIS-to-EHR provider cross-reference still holds the old identifier.",
        meaning: "A cross-reference translates one system's identifiers into the other's. The stale entry is the cause, and the interface analyst can correct it directly.",
      },
    ],
    findingsHint: 'That the result is final in the LIS, where the message failed and why, and that only one provider is affected.',
    noEscalation: 'The stale cross-reference entry is corrected in the interface tables the interface analyst manages. Escalation would add delay, not expertise.',
    correction: {
      action: 'Confirm the correction',
      source: 'Interface engine',
      finding: "The cross-reference now holds the provider's current identifier. The four failed messages were resubmitted and the EHR accepted each one (MSA-1 = AA).",
      meaning: 'The fix is in place. Record it, then validate in the EHR itself before resolving.',
    },
    correctionHint: 'The cross-reference change and the four resubmitted messages, with their acknowledgements.',
    validationHint: 'All four results display in the EHR with correct values, units and flags, and the error queue is empty.',
    recovery: {
      action: 'Check with the ED',
      source: 'Emergency Department',
      finding: 'The ED charge nurse sees the CBC and the three other results on an ED workstation. New results for this provider arrive normally, and the laboratory has stopped phoning results.',
      meaning: "The ED's normal result-review workflow is back.",
    },
    reference: {
      rootCause: "The provider's identifier changed in the EHR, but the LIS-to-EHR cross-reference kept the old one, so the EHR rejected that provider's results.",
      correctiveAction: 'Updated the cross-reference and resubmitted the four failed result messages.',
      validation: 'All four results display correctly in the EHR; the interface error queue is empty.',
    },
  },
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1003',
    title: 'Corrected results not replacing originals in the EHR',
    department: 'Pediatric clinics and Chemistry',
    systems: ['LIS', 'Interface engine', 'EHR'],
    focus: 'Corrected-result propagation and escalation with a complete hand-off',
    startAfterSteps: 8,
    impact: {
      workflow: 'Pediatric clinicians reviewing corrected alkaline phosphatase results',
      workaround: 'Laboratory result comment directing clinicians to the age-appropriate range',
      stages: {
        active: {
          disruption: '37 pediatric results are corrected in the LIS, but the EHR still shows the adult range and High flags.',
          backlog: '37 corrections not in the EHR',
        },
        stabilized: {
          disruption: 'The laboratory comment points clinicians to the right range, but they may still act on the flag they see.',
          backlog: '37 corrections, plus earlier ones under review',
        },
        recovering: {
          disruption: 'Filtered corrections are being resent to the EHR in their original order.',
          backlog: '48 corrections being resent',
        },
        restored: {
          disruption: 'Clinicians see corrected ranges and flags in the EHR, with the original kept in history. The interim comment has been retired.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the result status in the LIS',
        source: 'LIS',
        finding: 'Each of the 37 results has status Corrected, with the pediatric range, the right flag and the correction comment.',
        meaning: 'The source is right. The corrected version has not replaced the original downstream.',
      },
      {
        action: 'Check the result history in the EHR',
        source: 'EHR',
        finding: 'The EHR still shows the original adult range and High flag. Its result history has no corrected version for any of the 37.',
        meaning: "The EHR never received the corrections. A correction travels as a new message with a 'corrected' status, so look for where those messages stopped.",
      },
      {
        action: 'Trace the corrected messages',
        source: 'Interface engine',
        finding: "37 result messages with status C (corrected, OBX-11) arrived at 19:31 and are marked 'Filtered', not sent. Final (F) and preliminary (P) results are flowing.",
        meaning: 'The interface engine received the corrections and deliberately did not forward them. Something filters by result status.',
      },
      {
        action: 'Review the outbound route',
        source: 'Interface engine',
        finding: 'The route to the EHR passes only F and P result statuses. The filter was added during channel maintenance on 11/26. Eleven other corrections from chemistry and hematology have been filtered since then.',
        meaning: "The filter is the cause, and it affects every correction since 11/26, not just this test. Route changes go through the Interface Team's change control.",
      },
    ],
    findingsHint: 'That the LIS is correct, where the corrected messages stopped, and that all corrections since 11/26 are affected.',
    escalation: {
      destination: 'Interface Team',
      why: 'The outbound route belongs to the Interface Team and changes go through their change control. They also need to resend the filtered messages in their original order.',
      handoff: '48 corrected results filtered since 11/26; the route passes only F and P; finals and preliminaries unaffected; the laboratory confirms each correction was phoned to the provider.',
      ownership: 'You keep the ticket: confirm the corrections display in the EHR, keep the clinic informed, and validate before resolving.',
    },
    correction: {
      action: "Record the Interface Team's response",
      source: 'Interface Team',
      finding: 'Under an emergency change the route now passes corrected (C) results. The 48 filtered messages were resent in their original order and the EHR accepted all 48 (MSA-1 = AA).',
      meaning: 'The route is fixed and the corrections have been resent. Resume the investigation and confirm what clinicians now see.',
    },
    correctionHint: 'The route change, the 48 resent corrections, and the check added so future route changes test corrected results.',
    validationHint: 'Corrected results display in the EHR marked as corrected, with the original kept in history, and a new test correction arrives end to end.',
    recovery: {
      action: 'Check with the pediatric clinic',
      source: 'Pediatric clinic',
      finding: "Dr. Chiweshe sees corrected ranges and flags for her patients, each marked as corrected with the original in the history. The laboratory has stopped adding the interim comment.",
      meaning: 'Clinicians are working from the corrected results again.',
    },
    reference: {
      rootCause: 'A route filter added on 11/26 passed only final and preliminary results, so corrected results stopped at the interface engine.',
      correctiveAction: 'The Interface Team let corrected results through and resent the 48 filtered corrections.',
      validation: 'Corrected results display in the EHR as corrected, with the original kept in history.',
    },
  },
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1006',
    title: 'New in-house assay cannot be ordered from clinics',
    department: 'Endocrinology clinic',
    systems: ['EHR order catalog', 'Order interface', 'LIS'],
    focus: 'Test compendium and order catalog configuration',
    startAfterSteps: 1,
    impact: {
      workflow: 'Ordering IGF-1 from clinic visits',
      workaround: 'Paper requisitions, re-entered in the LIS by laboratory client services',
      stages: {
        active: {
          disruption: 'Endocrinology providers cannot find or sign an IGF-1 order during clinic visits.',
          backlog: '6 paper orders today',
        },
        stabilized: {
          disruption: 'Client services re-enters paper orders in the LIS. Some specimens were sent to the reference laboratory by mistake.',
          backlog: '14 paper orders this week',
        },
        recovering: {
          disruption: 'The new orderable is available in clinics; client services is entering the last paper orders.',
          backlog: '3 paper orders left to enter',
        },
        restored: {
          disruption: 'Providers order IGF-1 electronically from clinic visits and the paper workaround has stopped.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the LIS test',
        source: 'LIS',
        finding: 'The in-house IGF-1 test has been active since 12/01 and results normally for orders entered in the LIS.',
        meaning: 'The laboratory side works. The gap is between placing the order and the LIS.',
      },
      {
        action: 'Check the order interface mapping',
        source: 'Order interface',
        finding: 'A new EHR orderable for IGF-1 exists and maps to the new LIS test code. Inpatient IGF-1 orders reach the LIS correctly.',
        meaning: 'Orders that are placed reach the LIS with the right code, so the mapping is not the problem.',
      },
      {
        action: 'Check the clinic order catalog',
        source: 'EHR',
        finding: 'The new orderable was released only to the inpatient catalog. Clinic order search and the endocrinology preference list still point to the old reference-laboratory test, inactivated on 12/01.',
        meaning: 'A new test has to be released everywhere it is ordered. The clinic catalog was missed, so clinic users only find the retired test.',
      },
      {
        action: 'Check the other tests moved in-house',
        source: 'EHR',
        finding: 'The two other tests moved in-house on 12/01 were released to both catalogs correctly.',
        meaning: 'This is a one-off release gap, not a systematic build problem.',
      },
    ],
    findingsHint: 'That the LIS test and the mapping work, and that the orderable is missing from the clinic catalog.',
    noEscalation: "The fix is a catalog release within the EHR team's own build process; no other team's expertise is needed.",
    correction: {
      action: 'Confirm the build change',
      source: 'EHR build',
      finding: 'The approved change released the IGF-1 orderable to the clinic catalog, replaced the old test on the endocrinology preference list, and pointed searches for the old name to the new test.',
      meaning: 'Clinics can now find the right test. Record the change, then place a test order to validate it.',
    },
    correctionHint: 'The catalog release, the preference-list change and the search redirect.',
    validationHint: 'A test order from a clinic visit reaches the LIS with the new test code and the right specimen requirements.',
    recovery: {
      action: 'Check with the endocrinology clinic',
      source: 'Endocrinology clinic',
      finding: 'Providers placed IGF-1 orders from clinic visits all afternoon. Client services entered the last paper orders and has stopped the workaround.',
      meaning: 'Electronic ordering is back in normal use.',
    },
    reference: {
      rootCause: 'The new IGF-1 orderable was released only to the inpatient catalog, so clinics could only find the retired reference-laboratory test.',
      correctiveAction: 'Released the orderable to the clinic catalog and updated the preference list and search.',
      validation: 'A test order from a clinic visit generated the new LIS test code with the right specimen requirements.',
    },
  },
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1020',
    title: 'Critical results not raising EHR alerts',
    department: 'Emergency Department and inpatient units',
    systems: ['LIS', 'Result message', 'EHR alert rule'],
    focus: 'Workflow rules across systems, with the safety workaround kept in place',
    startAfterSteps: 2,
    impact: {
      workflow: 'Critical-result alerts to clinicians in the EHR',
      workaround: "The laboratory's phone notification with read-back, which continues for every critical result",
      stages: {
        active: {
          disruption: 'Critical results file in the EHR as abnormal only, so clinicians reviewing results may not see that they are critical.',
          backlog: '3 critical results without alerts today',
        },
        stabilized: {
          disruption: "The laboratory's phone notification continues for every critical result, and nursing leadership knows EHR alerts are not firing.",
          backlog: '29 critical results without alerts since 12/03',
        },
        recovering: {
          disruption: 'The corrected alert rule is live; new critical results are being watched for alerts.',
          backlog: 'No new missed alerts',
        },
        restored: {
          disruption: 'Critical results raise EHR alerts again for the ordering provider and the assigned nurse. The interim reminder has been withdrawn.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the laboratory side',
        source: 'LIS',
        finding: 'The three results are flagged critical in the LIS, and each phone call is documented with read-back.',
        meaning: "The laboratory's own notification is working. The gap is the EHR's alert.",
      },
      {
        action: 'Compare the result messages',
        source: 'Interface engine',
        finding: 'Since the LIS upgrade on 12/03, critical results are sent with abnormal flag HH or LL (OBX-8). Before the upgrade every critical result carried AA. The change is in the release notes.',
        meaning: 'The abnormal flag tells the EHR how abnormal a result is. The flag values changed; the messages are valid.',
      },
      {
        action: 'Review the EHR alert rule',
        source: 'EHR',
        finding: 'The critical-result alert rule fires only on AA. Results flagged HH or LL file normally and display as abnormal, but create no alert.',
        meaning: 'The rule was not updated when the LIS changed. This is a configuration mismatch between systems, not an outage.',
      },
      {
        action: 'Check the scope',
        source: 'LIS',
        finding: '29 critical results since 12/03 were affected. The laboratory call log shows a documented phone notification for each.',
        meaning: 'No critical result went unreported, but the EHR safety net has been missing since the upgrade.',
      },
    ],
    findingsHint: 'That the laboratory notification works, the flag change, the rule that only matches AA, and the scope.',
    noEscalation: 'The alert rule is EHR configuration the application team changes through an emergency change; no other team is needed.',
    correction: {
      action: 'Confirm the rule change',
      source: 'EHR build',
      finding: 'The emergency change is live: the critical-result alert rule now fires on AA, HH and LL.',
      meaning: 'The rule matches what the LIS sends. Record the change, then validate with test results.',
    },
    correctionHint: 'The rule change, and the check added to LIS upgrade reviews for downstream code changes.',
    validationHint: 'Test critical results flagged HH and LL each create an alert for the ordering provider and the assigned nurse.',
    recovery: {
      action: 'Check with the ED',
      source: 'Emergency Department',
      finding: 'The next two critical results created alerts for the ordering provider and the assigned nurse. Nursing leadership withdrew the interim reminder.',
      meaning: 'The EHR safety net is working alongside the laboratory phone call again.',
    },
    reference: {
      rootCause: 'The LIS upgrade changed critical flags from AA to HH and LL, and the EHR alert rule matched only AA.',
      correctiveAction: 'Updated the alert rule to fire on AA, HH and LL.',
      validation: 'Test critical results with each flag created alerts for the provider and the nurse.',
    },
  },
  // -------------------------------------------------------------------------
  {
    ticketId: 'INC-1014',
    title: 'Urine culture still showing as preliminary',
    department: 'Infection Prevention and Microbiology',
    systems: ['LIS (microbiology)', 'Interface engine', 'EHR'],
    focus: 'Preliminary versus final result status: workflow, not interface',
    startAfterSteps: 2,
    impact: {
      workflow: 'Final culture results for clinicians and infection surveillance',
      workaround: 'Microbiology confirming final status by phone',
      stages: {
        active: {
          disruption: 'A finalized urine culture still shows as Preliminary in the EHR, so infection prevention cannot count it.',
          backlog: '1 culture showing as preliminary',
        },
        stabilized: {
          disruption: 'Microbiology confirms the final status by phone. Clinicians may wait for a result that already exists.',
          backlog: '1 culture; others being checked',
        },
        recovering: {
          disruption: 'The verified final result has been sent; surveillance reporting is catching up.',
          backlog: 'Final result sent',
        },
        restored: {
          disruption: 'The culture shows as Final in the EHR and surveillance reporting is up to date.',
          backlog: 'None',
        },
      },
    },
    evidence: [
      {
        action: 'Check the EHR',
        source: 'EHR',
        finding: "The culture and susceptibility panel display as Preliminary. The patient's other results show no problems.",
        meaning: 'The EHR shows the last status it received. Check whether a final result was ever sent.',
      },
      {
        action: 'Check the interface history',
        source: 'Interface engine',
        finding: 'Only a preliminary result message (OBR-25 = P) was sent for this culture. There are no failed messages in the results channel.',
        meaning: 'Nothing failed in transit: the final result was never sent. Look upstream, in the LIS.',
      },
      {
        action: 'Check the culture in the LIS',
        source: 'LIS',
        finding: 'The susceptibility was corrected on 11/23. The correction was saved but not verified, so the LIS still holds the culture as preliminary.',
        meaning: 'In the LIS, saving keeps a result as work in progress and verifying releases it. The status mismatch is a missed workflow step, not an interface fault.',
      },
      {
        action: 'Check for other unverified cultures',
        source: 'LIS',
        finding: 'The pending-verification report shows no other cultures saved but unverified.',
        meaning: 'One case, not a pattern, though a handoff check would stop it recurring.',
      },
    ],
    findingsHint: 'That no final message was ever sent, and that the culture was saved but not verified in the LIS.',
    noEscalation: 'Microbiology can verify the result in the LIS; no interface or vendor work is needed.',
    correction: {
      action: "Confirm microbiology's verification",
      source: 'Microbiology',
      finding: 'A microbiology technologist verified the corrected susceptibility. A final result message (OBR-25 = F) was sent and acknowledged.',
      meaning: 'The final result is on its way. Record it, then validate what the EHR shows.',
    },
    correctionHint: 'The verification, the final message, and the handoff check added for unverified results.',
    validationHint: 'The culture and susceptibility panel display as Final in the EHR with the corrected interpretation.',
    recovery: {
      action: 'Check with infection prevention',
      source: 'Infection Prevention',
      finding: 'The culture shows as Final with the corrected interpretation, and infection prevention has recorded it. The microbiology supervisor added a pending-verification check to shift handoff.',
      meaning: 'Surveillance reporting is working from final results again.',
    },
    reference: {
      rootCause: 'A corrected susceptibility was saved but not verified, so the culture stayed preliminary and no final result was sent.',
      correctiveAction: 'Microbiology verified the result, the final message was sent, and a handoff check was added.',
      validation: 'The culture displays as Final in the EHR with the corrected interpretation.',
    },
  },
];

export const simulationFor = (ticketId: string): SimulationDefinition | undefined => SIMULATIONS.find((s) => s.ticketId === ticketId);

/** The demo route that lists the simulations. */
export const GUIDED_PATH = '/guided';

/** One line for the entry page and the selector. */
export const GUIDED_SUMMARY =
  "Work a laboratory incident as the application analyst: follow the evidence across the analyzer, LIS, interface and EHR, restore the department's workflow, then resolve and close the ticket.";
