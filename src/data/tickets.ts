import { buildTicket, type TicketSeed } from './buildTicket';
import type { Ticket } from '../types/ticket';

/**
 * Synthetic healthcare application-support tickets.
 *
 * All people, identifiers, and events are fictional. No patient information,
 * PHI, or production system data is represented. Accession numbers and
 * reference numbers are invented for realism only.
 *
 * Each ticket's status, timeline, and resolution fields are derived from its
 * workflow steps by `buildTicket`.
 */

// Analyst directory ids (see analysts.ts)
const RUTENDO = 'AN-101'; // LIS Analyst
const TENDAI = 'AN-102'; // EHR Analyst
const FARAI = 'AN-103'; // Interface Analyst
const TINASHE = 'AN-104'; // Clinical Applications Analyst
const TADIWA = 'AN-105'; // Senior Application Analyst
const SIMBARASHE = 'AN-106'; // EHR Analyst (access & registration)

/** The seed definitions. The recruiter demo's guided simulations replay a ticket from part-way through its steps. */
export const ticketSeeds: readonly TicketSeed[] = [
  // -------------------------------------------------------------------------
  {
    id: 'INC-1001',
    title: 'CBC results not appearing in EHR',
    description:
      'ED provider cannot see a complete blood count in the EHR for a patient being evaluated for possible sepsis. The laboratory confirms the result was verified at 08:41. Other results for this patient are visible.',
    requester: 'Rumbidzai Chirenje',
    requesterRole: 'ED Charge Nurse',
    department: 'Emergency Department',
    application: 'Interface Engine',
    module: 'Outbound Results Interface (ORU^R01)',
    category: 'Interface / HL7',
    priority: 'High',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description:
        'Treatment decisions for an ED patient are delayed while staff call the laboratory for verbal results.',
      workaround: 'Laboratory reading final results to the ED provider by phone with read-back.',
    },
    createdAt: '2026-11-18 09:04',
    steps: [
      { at: '2026-11-18 09:11', kind: 'assign', analystId: FARAI, by: TADIWA },
      { at: '2026-11-18 09:13', kind: 'status', to: 'In Progress', by: FARAI },
      {
        at: '2026-11-18 09:15',
        kind: 'note',
        by: FARAI,
        title: 'LIS reviewed',
        detail: 'Result for accession 26-HEM-041873 confirmed as final in the laboratory system.',
      },
      {
        at: '2026-11-18 09:23',
        kind: 'note',
        by: FARAI,
        title: 'Interface queue reviewed',
        detail:
          'Outbound ORU message found in Failed status. The EHR returned an application error acknowledgment (MSA-1 = AE): "Ordering provider not found."',
      },
      {
        at: '2026-11-18 09:31',
        kind: 'note',
        by: FARAI,
        title: 'Provider cross-reference checked',
        detail:
          "The ordering provider's identifier changed during re-credentialing on 11/17. The LIS-to-EHR provider cross-reference still held the previous identifier. Three more failed ORU messages for the same provider found.",
      },
      {
        at: '2026-11-18 09:42',
        kind: 'note',
        by: FARAI,
        title: 'Corrective action completed',
        detail:
          'Cross-reference entry updated. All four failed messages resubmitted; application accept acknowledgments (AA) received for each.',
      },
      {
        at: '2026-11-18 09:50',
        kind: 'note',
        by: FARAI,
        title: 'Result delivery verified',
        detail: 'CBC and the three additional results confirmed in the EHR. ED charge nurse confirmed visibility.',
      },
      {
        at: '2026-11-18 09:55',
        kind: 'resolve',
        by: FARAI,
        validatedAt: '2026-11-18 09:50',
        rootCause:
          "Provider identifier mismatch. The ordering provider's ID was changed in the EHR provider master during re-credentialing, but the LIS-to-EHR provider cross-reference was not updated, so the EHR rejected result messages for that provider.",
        resolutionSummary:
          'Updated the provider cross-reference and resubmitted four failed ORU^R01 messages from the interface error queue; all were accepted by the EHR. Credentialing workflow owner notified so provider ID changes trigger a cross-reference update.',
        validationPerformed:
          'Confirmed the CBC and three additional results display in the EHR with correct values, units, flags, and reference ranges. ED charge nurse verified visibility from an ED workstation. Results-channel error queue confirmed empty.',
      },
      {
        at: '2026-11-19 10:30',
        kind: 'close',
        by: TADIWA,
        comment: 'post-resolution review completed with credentialing',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1002',
    title: 'New laboratory employee unable to access LIS result entry',
    description:
      'A newly hired medical laboratory scientist completed LIS training but cannot access result entry or verification on the hematology bench. The account signs in successfully but only specimen receipt menus are available. The employee is scheduled to work independently starting tomorrow.',
    requester: 'Vimbai Gumbo',
    requesterRole: 'Hematology Laboratory Supervisor',
    department: 'Laboratory',
    application: 'LIS',
    module: 'User Security / Role Provisioning',
    category: 'Access / Security',
    priority: 'Medium',
    impact: {
      scope: 'Single User',
      patientCareImpact: false,
      description: 'One new technologist cannot enter or verify results, reducing hematology bench staffing by one.',
      workaround: 'Employee is shadowing a credentialed technologist, who performs all result entry and verification.',
    },
    createdAt: '2026-12-03 07:12',
    steps: [
      { at: '2026-12-03 07:30', kind: 'assign', analystId: RUTENDO },
      { at: '2026-12-03 07:38', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-12-03 07:45',
        kind: 'note',
        by: RUTENDO,
        title: 'Account reviewed',
        detail:
          "Account is active. Assigned security role is 'Lab Assistant – Specimen Processing', which does not include result entry or verification.",
      },
      {
        at: '2026-12-03 07:52',
        kind: 'note',
        by: RUTENDO,
        title: 'Access request compared',
        detail:
          "Approved access request specifies 'Medical Laboratory Scientist – Hematology/Coagulation'. The wrong role template was selected during provisioning.",
      },
      {
        at: '2026-12-03 08:05',
        kind: 'status',
        to: 'Pending',
        by: RUTENDO,
        reason: 'awaiting laboratory manager confirmation of bench competencies',
      },
      {
        at: '2026-12-03 10:15',
        kind: 'status',
        to: 'In Progress',
        by: RUTENDO,
        reason: 'competency confirmation received',
      },
      {
        at: '2026-12-03 10:22',
        kind: 'note',
        by: RUTENDO,
        title: 'Role corrected',
        detail:
          'Security role changed to Medical Laboratory Scientist – Hematology/Coagulation and the specimen-processing role removed. No blood bank or microbiology verification access granted, per the approved request.',
      },
      {
        at: '2026-12-03 10:40',
        kind: 'resolve',
        by: RUTENDO,
        validatedAt: '2026-12-03 10:35',
        rootCause:
          'Incorrect role template selected during account provisioning: a specimen-processing role was assigned instead of the medical laboratory scientist role on the approved access request.',
        resolutionSummary:
          'Replaced the assigned role with the approved Medical Laboratory Scientist – Hematology/Coagulation role and removed the incorrect role. Feedback sent to the access coordinator to add a role check to the provisioning checklist.',
        validationPerformed:
          'Employee signed in with the supervisor present and confirmed result entry and verification on the hematology and coagulation benches. Confirmed the account cannot verify blood bank or microbiology results (least-privilege check).',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1003',
    title: 'Pediatric alkaline phosphatase range error and corrected results missing from EHR',
    description:
      'Alkaline phosphatase results for pediatric patients are displaying the adult reference range and are flagged High when values are normal for age. Several results reviewed in clinic this afternoon were affected. Concern for unnecessary follow-up testing.',
    requester: 'Dr. Tsitsi Chiweshe',
    requesterRole: 'Pediatrician',
    department: 'Outpatient Clinic',
    application: 'LIS',
    module: 'Test Build / Reference Ranges',
    category: 'Configuration',
    priority: 'High',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        'Pediatric alkaline phosphatase results in every care setting may show incorrect abnormal flags, risking misinterpretation and unnecessary follow-up.',
      workaround:
        'Laboratory adding a result comment to pediatric alkaline phosphatase results directing clinicians to the age-appropriate range.',
    },
    createdAt: '2026-12-04 14:20',
    steps: [
      { at: '2026-12-04 14:32', kind: 'assign', analystId: RUTENDO, by: TADIWA },
      { at: '2026-12-04 14:40', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-12-04 14:58',
        kind: 'note',
        by: RUTENDO,
        title: 'Test build reviewed',
        detail:
          'Reference ranges were rebuilt on 12/01 for a new chemistry reagent lot. The new range set contains only an adult range (18 years and older); pediatric age bands were not carried forward.',
      },
      {
        at: '2026-12-04 15:20',
        kind: 'note',
        by: RUTENDO,
        title: 'Impact assessed',
        detail:
          '37 pediatric alkaline phosphatase results verified since 12/01 displayed the adult range and an incorrect High flag. The laboratory medical director approved the interim result comment and asked for corrected reports once the build is fixed.',
      },
      {
        at: '2026-12-04 18:45',
        kind: 'note',
        by: RUTENDO,
        title: 'Range build corrected',
        detail:
          'Pediatric age bands rebuilt from the approved range table and validated by chemistry with synthetic specimens in TEST. Migrated to production at 18:30 under an emergency change approved by the laboratory medical director.',
      },
      {
        at: '2026-12-04 19:30',
        kind: 'note',
        by: RUTENDO,
        title: 'Corrected reports released',
        detail:
          'The 37 affected results were re-released from the LIS as corrected reports with the age-appropriate range and flag and the standard correction comment. The LIS shows each one as Corrected.',
      },
      {
        at: '2026-12-04 19:50',
        kind: 'note',
        by: RUTENDO,
        title: 'Corrections not visible in the EHR',
        detail:
          'Spot-checked five corrected results in the EHR. All still show the original adult range and High flag, with no corrected indicator. The problem is now downstream of the LIS.',
      },
      { at: '2026-12-04 19:55', kind: 'assign', analystId: TADIWA, by: RUTENDO },
      {
        at: '2026-12-04 20:15',
        kind: 'note',
        by: TADIWA,
        title: 'Interface engine reviewed',
        detail:
          'The 37 corrected ORU^R01 messages reached the interface engine at 19:31 with result status C (corrected) in OBX-11 and were marked Filtered instead of being sent. The outbound route to the EHR passes only final (F) and preliminary (P) results. The status filter was added during channel maintenance on 11/26 and left out corrected results.',
      },
      {
        at: '2026-12-04 20:40',
        kind: 'note',
        by: TADIWA,
        title: 'Scope of filtered corrections',
        detail:
          'Interface engine history shows 11 more corrected results from chemistry and hematology filtered since 11/26. The laboratory confirmed each correction had been communicated to the ordering provider under its result-correction procedure, but the EHR still showed the original values.',
      },
      {
        at: '2026-12-04 21:10',
        kind: 'note',
        by: TADIWA,
        title: 'Route corrected and messages resubmitted',
        detail:
          'Route filter changed to pass corrected (C) results under an emergency change. The 48 filtered messages were resubmitted in their original order; the EHR returned application accept acknowledgments (AA) for all 48.',
      },
      {
        at: '2026-12-04 21:35',
        kind: 'note',
        by: TADIWA,
        title: 'EHR display checked',
        detail:
          'Sampled 12 of the 48 results in the EHR, including five pediatric alkaline phosphatase results. Each shows the corrected value or range, the corrected indicator and the correction comment, and the original result is kept in the result history.',
      },
      {
        at: '2026-12-05 07:30',
        kind: 'note',
        by: TADIWA,
        title: 'Clinic confirmation',
        detail: 'Dr. Chiweshe reviewed corrected results for three of her clinic patients in the EHR; each shows the age-appropriate range and flag.',
      },
      {
        at: '2026-12-05 07:40',
        kind: 'resolve',
        by: TADIWA,
        validatedAt: '2026-12-05 07:30',
        rootCause:
          'Two linked faults. The 12/01 reference-range rebuild for a new reagent lot left out the pediatric age bands, so pediatric results were flagged against the adult range. When the laboratory issued corrected reports, a status filter added to the outbound result route on 11/26 passed only final and preliminary results, so corrected (C) results stopped at the interface engine and never replaced the originals in the EHR.',
        resolutionSummary:
          'Restored the pediatric age bands from the approved range table and released corrected reports for the 37 affected results. Changed the outbound route filter to pass corrected results and resubmitted all 48 corrections filtered since 11/26. Added corrected-result delivery to the interface change checklist and to the LIS post-change validation steps.',
        validationPerformed:
          'Chemistry resulted synthetic specimens for each pediatric age band and confirmed the range and flag. Sampled 12 of the 48 resubmitted corrections in the EHR: each displayed the corrected result with the original kept in history. A synthetic corrected result sent end to end reached the EHR within one minute. The requesting pediatrician confirmed the corrected results in the EHR.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1004',
    title: 'Duplicate patient record detected after ED registration',
    description:
      'The duplicate-record work queue flagged two medical records created for what appears to be the same patient during an ED visit on 12/02. Laboratory orders and results were placed on both records, so results are split across two charts.',
    requester: 'Chengetai Mutasa',
    requesterRole: 'HIM Data Integrity Specialist',
    department: 'Health Information Management',
    application: 'Patient Registration',
    module: 'Enterprise Master Patient Index (EMPI)',
    category: 'Patient Identity',
    priority: 'High',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: true,
      description:
        "Clinicians viewing either record see an incomplete result history, which could affect clinical decisions.",
      workaround: "Both records carry a 'possible duplicate — review both charts' alert until the merge is complete.",
    },
    createdAt: '2026-12-03 09:40',
    steps: [
      { at: '2026-12-03 09:58', kind: 'assign', analystId: SIMBARASHE, by: TADIWA },
      { at: '2026-12-03 10:10', kind: 'status', to: 'In Progress', by: SIMBARASHE },
      {
        at: '2026-12-03 10:25',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Registration events reviewed',
        detail:
          'Second record was created by ED quick registration at 02:14 on 12/02 under a temporary trauma alias. Alias-to-permanent record reconciliation was not completed after the patient was identified.',
      },
      {
        at: '2026-12-03 10:48',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Downstream systems checked',
        detail:
          'LIS, radiology, and pharmacy each hold orders on both records. The merge must propagate to downstream systems through ADT merge messages (A40).',
      },
      {
        at: '2026-12-03 11:05',
        kind: 'status',
        to: 'Pending',
        by: SIMBARASHE,
        reason: 'awaiting HIM identity verification and merge approval',
      },
      {
        at: '2026-12-04 15:30',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Follow-up with HIM',
        detail:
          'HIM identity verification in progress. Merge and downstream A40 validation will be scheduled once HIM approves.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1005',
    title: 'HL7 laboratory result messages accumulating in interface queue',
    description:
      'Interface monitoring alert for the outbound laboratory results channel. Queue depth is over 1,400 messages and climbing. No laboratory results have reached the EHR since approximately 02:15, although results are final in the LIS.',
    requester: 'Kudakwashe Chikomba',
    requesterRole: 'Night Shift Laboratory Supervisor',
    department: 'Laboratory',
    application: 'Interface Engine',
    module: 'Outbound Lab Results Channel (LIS → EHR)',
    category: 'Interface / HL7',
    priority: 'High',
    impact: {
      scope: 'Organization-wide',
      patientCareImpact: true,
      description:
        'No laboratory results, including critical values, are reaching the EHR for any inpatient, ED, or outpatient location.',
      workaround:
        'Laboratory downtime procedure activated: critical values called to units; ED and ICU using the LIS result inquiry view.',
    },
    createdAt: '2026-11-26 02:47',
    steps: [
      { at: '2026-11-26 02:52', kind: 'assign', analystId: FARAI },
      { at: '2026-11-26 02:54', kind: 'status', to: 'In Progress', by: FARAI },
      {
        at: '2026-11-26 02:55',
        kind: 'priority',
        to: 'Critical',
        by: FARAI,
        reason: 'result delivery to the EHR is down for all locations',
      },
      {
        at: '2026-11-26 03:02',
        kind: 'note',
        by: FARAI,
        title: 'Interface channel reviewed',
        detail:
          "Channel is running, but every send attempt fails with 'connection refused' from the EHR inbound listener. Queue depth 1,432.",
      },
      {
        at: '2026-11-26 03:10',
        kind: 'note',
        by: FARAI,
        title: 'Receiving system checked',
        detail:
          'EHR inbound HL7 listener port is not accepting connections. The server was included in the 01:00–02:00 operating-system patch window.',
      },
      {
        at: '2026-11-26 03:14',
        kind: 'escalate',
        by: FARAI,
        destination: 'Infrastructure Team',
        reason: 'receiving EHR interface server unavailable after patching',
        notes:
          'Requested on-call infrastructure engineer verify EHR interface server health and the HL7 listener service. Laboratory downtime procedure is active.',
        externalReference: 'INF-22071',
      },
      {
        at: '2026-11-26 04:05',
        kind: 'status',
        to: 'In Progress',
        by: FARAI,
        reason: 'Infrastructure Team restored the listener service; queue recovery resumed by interface analyst',
      },
      {
        at: '2026-11-26 04:05',
        kind: 'note',
        by: FARAI,
        title: 'Listener service restored',
        detail:
          'Infrastructure confirmed the listener service was set to manual start and did not restart after the patch reboot. Service started and set to automatic. Connection re-established at 04:03.',
      },
      {
        at: '2026-11-26 04:40',
        kind: 'note',
        by: FARAI,
        title: 'Queue reprocessed',
        detail: 'All 1,432 queued messages processed in original sequence. Queue depth 0 at 04:36; no messages in error.',
      },
      {
        at: '2026-11-26 04:52',
        kind: 'note',
        by: FARAI,
        title: 'Result delivery verified',
        detail:
          'Twelve results across chemistry, hematology, and microbiology verified in the EHR against the LIS. ED and ICU charge nurses confirmed new results visible. Downtime procedure ended at 04:55.',
      },
      {
        at: '2026-11-26 04:58',
        kind: 'resolve',
        by: FARAI,
        validatedAt: '2026-11-26 04:52',
        rootCause:
          'The EHR inbound HL7 listener service was configured for manual start and did not restart after the scheduled operating-system patch reboot, so the receiving application refused all connections from the interface engine.',
        resolutionSummary:
          'Infrastructure Team started the listener service and set it to automatic start. The interface engine reprocessed all 1,432 queued result messages in sequence with no errors. Laboratory downtime procedure ended after confirmation.',
        validationPerformed:
          'Queue depth confirmed at 0 with no errored messages. Twelve results across chemistry, hematology, and microbiology verified in the EHR against the LIS. ED and ICU charge nurses confirmed new results were visible.',
      },
      {
        at: '2026-11-27 09:15',
        kind: 'close',
        by: TADIWA,
        comment: 'post-incident review completed; patch checklist now includes interface listener verification',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1006',
    title: 'New in-house IGF-1 assay cannot be ordered from clinic visits',
    description:
      "Since the laboratory brought insulin-like growth factor 1 (IGF-1) testing in-house on 12/01, providers cannot find the new test in clinic order search. Searching 'IGF-1' returns only the old reference-laboratory test, which displays 'This orderable is no longer available' and cannot be signed. Affects every endocrinology provider this week.",
    requester: 'Dr. Takudzwa Muchengeti',
    requesterRole: 'Endocrinologist',
    department: 'Outpatient Clinic',
    application: 'Orders',
    module: 'Laboratory Order Catalog',
    category: 'EHR Application',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: false,
      description:
        'Providers cannot order IGF-1 electronically from clinic visits. Paper orders are being sent to the reference laboratory for a test the laboratory now performs in-house.',
      workaround:
        'Providers using a paper requisition; laboratory client services entering each order in the LIS against the new in-house test.',
    },
    createdAt: '2026-12-04 16:05',
    steps: [
      { at: '2026-12-04 16:30', kind: 'assign', analystId: TENDAI, by: TADIWA },
      {
        at: '2026-12-04 17:10',
        kind: 'note',
        by: TENDAI,
        title: 'Compendium chain checked',
        detail:
          'LIS: the new IGF-1 test has been active since 12/01 and results normally. Order interface: the new EHR orderable is mapped to the LIS test code. EHR: the new orderable was released only to the inpatient order catalog. The clinic catalog and the endocrinology preference list still point to the reference-laboratory orderable, which was inactivated on 12/01.',
      },
      {
        at: '2026-12-04 17:35',
        kind: 'note',
        by: TENDAI,
        title: 'Change request drafted',
        detail:
          'Drafted a build request to release the new orderable to the clinic catalog, replace the old test on the endocrinology preference list and point searches for the old name to the new test. Checking the other two tests moved in-house on 12/01 for the same gap before submitting.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1007',
    title: 'Laboratory specimen label printer unavailable in central processing',
    description:
      'The primary specimen label printer in central processing stopped printing at the start of day shift. LIS print jobs show as sent but nothing prints. The printer powers on and shows a ready status.',
    requester: 'Munashe Nyathi',
    requesterRole: 'Specimen Processing Lead',
    department: 'Laboratory',
    application: 'LIS',
    module: 'Specimen Labeling / Print Queues',
    category: 'Hardware / Peripheral',
    priority: 'High',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description:
        'Specimens cannot be labeled for aliquoting, delaying processing of morning inpatient draws and outpatient specimens.',
      workaround: 'Label jobs redirected to the backup printer at the hematology bench.',
    },
    createdAt: '2026-11-21 06:40',
    steps: [
      { at: '2026-11-21 06:48', kind: 'assign', analystId: RUTENDO },
      { at: '2026-11-21 06:50', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-11-21 06:58',
        kind: 'note',
        by: RUTENDO,
        title: 'LIS print queue reviewed',
        detail:
          'Jobs routed to the correct printer queue with no LIS errors. Queue temporarily redirected to the hematology backup printer.',
      },
      {
        at: '2026-11-21 07:10',
        kind: 'note',
        by: RUTENDO,
        title: 'Device checked on site',
        detail:
          "Printer configuration label shows a new IP address. The processing area network switch was replaced overnight and the printer's DHCP reservation was not carried over.",
      },
      {
        at: '2026-11-21 07:35',
        kind: 'note',
        by: RUTENDO,
        title: 'Network correction completed',
        detail: 'Network team restored the DHCP reservation. Printer power-cycled and back on its expected address at 07:41.',
      },
      {
        at: '2026-11-21 07:50',
        kind: 'note',
        by: RUTENDO,
        title: 'Test labels printed',
        detail:
          'Test labels printed for chemistry, hematology, and coagulation tube types. Barcodes scanned successfully at the processing workstation and on two analyzers.',
      },
      {
        at: '2026-11-21 07:55',
        kind: 'resolve',
        by: RUTENDO,
        validatedAt: '2026-11-21 07:50',
        rootCause:
          "The printer's DHCP reservation was not migrated during an overnight network switch replacement. The printer received a new IP address, so the LIS print queue was sending jobs to an address no longer in use.",
        resolutionSummary:
          'Network team restored the DHCP reservation and the printer returned to its expected address. LIS print queue moved back from the backup printer to the processing printer.',
        validationPerformed:
          'Printed test labels for multiple tube types; barcodes scanned successfully at the processing workstation and on chemistry and hematology analyzers. Processing lead confirmed normal printing for 15 minutes.',
      },
      { at: '2026-11-22 08:00', kind: 'close', by: RUTENDO, comment: 'no recurrence after 24 hours' },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1008',
    title: 'Surgical pathology addendum missing from patient chart',
    description:
      "A surgical pathology addendum shown as final in the laboratory system is not visible in the patient's chart. The original report is visible. The surgeon needs the addendum before a follow-up visit next week.",
    requester: 'Tariro Mapfumo',
    requesterRole: 'Surgery Clinic Nurse',
    department: 'Outpatient Clinic',
    application: 'Laboratory Results',
    module: 'Pathology Report Routing (MDM)',
    category: 'LIS',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: true,
      description: 'Final pathology addendum is not available to the care team for follow-up treatment planning.',
      workaround: 'Pathology office provided the addendum to the surgeon directly for review.',
    },
    createdAt: '2026-12-03 13:15',
    steps: [
      { at: '2026-12-03 13:40', kind: 'assign', analystId: RUTENDO, by: TADIWA },
      { at: '2026-12-03 13:52', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-12-03 14:20',
        kind: 'note',
        by: RUTENDO,
        title: 'LIS report status confirmed',
        detail: 'Addendum finalized in the LIS on 12/02 at 16:05 and transmitted as an HL7 MDM^T02 document message.',
      },
      {
        at: '2026-12-03 14:45',
        kind: 'note',
        by: RUTENDO,
        title: 'Interface delivery confirmed',
        detail:
          "Message delivered and acknowledged (AA) by the EHR. It used document type code 'SP-ADD', introduced with the pathology module update on 11/30.",
      },
      {
        at: '2026-12-03 15:30',
        kind: 'note',
        by: RUTENDO,
        title: 'EHR document filing reviewed',
        detail:
          "EHR filed the document to the unassigned-documents holding queue because 'SP-ADD' has no document-type mapping. Six other addenda since 11/30 are in the same queue.",
      },
      {
        at: '2026-12-03 15:42',
        kind: 'escalate',
        by: RUTENDO,
        destination: 'Interface Team',
        reason: 'document-type mapping change required',
        notes:
          "Requested a mapping for 'SP-ADD' to the Pathology Report document type and re-filing of the seven held addenda. Change requires change-control approval.",
        externalReference: 'CHG-31842',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1009',
    title: 'Urine albumin trend shows a tenfold jump after chemistry unit change',
    description:
      "Diabetes clinic staff report that urine albumin results since 12/01 look about ten times higher than each patient's earlier results on the EHR trend graph, although the patients are stable. The monthly diabetes quality report also shows a sudden rise in abnormal urine albumin results for December.",
    requester: 'Nyarai Mupfumi',
    requesterRole: 'Diabetes Program Nurse Coordinator',
    department: 'Outpatient Clinic',
    application: 'Laboratory Results',
    module: 'Result Display / Cumulative View',
    category: 'Configuration',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        'New and earlier urine albumin results appear on one trend line and in one cumulative-view column, so a stable patient can look markedly worse. Diabetes program quality figures are overstated until the data is corrected.',
      workaround:
        'Laboratory adding a result comment that urine albumin is reported in mg/L from 12/01; clinic staff asked to compare units before trending results.',
    },
    createdAt: '2026-12-03 10:05',
    steps: [
      { at: '2026-12-03 10:20', kind: 'assign', analystId: FARAI, by: TADIWA },
      { at: '2026-12-03 10:25', kind: 'status', to: 'In Progress', by: FARAI },
      {
        at: '2026-12-03 10:50',
        kind: 'note',
        by: FARAI,
        title: 'LIS build reviewed',
        detail:
          'Urine albumin moved to the new chemistry analyzer on 12/01 and now reports in mg/L instead of mg/dL, with an updated reference range. The local test code was kept, so new and earlier results share one result code.',
      },
      {
        at: '2026-12-03 11:15',
        kind: 'note',
        by: FARAI,
        title: 'Result messages reviewed',
        detail:
          'Outbound ORU^R01 messages are correct: OBX-6 carries the UCUM unit mg/L and OBX-7 the new range. The LOINC code in OBX-3 is unchanged, as expected, because LOINC identifies what is measured (a mass concentration), not the unit scale.',
      },
      {
        at: '2026-12-03 11:40',
        kind: 'note',
        by: FARAI,
        title: 'EHR and quality extract reviewed',
        detail:
          'The EHR files results by local code, so the trend graph and cumulative view plot mg/L values in the same series as earlier mg/dL values without conversion. The diabetes quality extract groups results by LOINC code and ignores the unit, so December values count ten times higher.',
      },
      {
        at: '2026-12-03 13:30',
        kind: 'note',
        by: FARAI,
        title: 'Options reviewed with the laboratory',
        detail:
          'Option A: a new local result code for mg/L results, so the EHR keeps separate series. Option B: keep one code and convert earlier mg/dL values. Either way, the quality extract owner will normalize on the OBX-6 unit. The laboratory medical director prefers Option A, which needs governance approval because health-maintenance rules reference the current code.',
      },
      {
        at: '2026-12-03 13:45',
        kind: 'status',
        to: 'Pending',
        by: FARAI,
        reason: 'awaiting Clinical Informatics Governance decision on the result code change',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1010',
    title: 'Require specimen source on microbiology culture orders',
    description:
      'Microbiology requests that specimen source and collection site become required fields on culture orders. About 6% of culture specimens received last month required a call to the ordering unit to clarify the source, delaying setup and occasionally requiring recollection.',
    requester: 'Shingirai Ndlovu',
    requesterRole: 'Microbiology Laboratory Manager',
    department: 'Laboratory',
    application: 'Orders',
    module: 'Laboratory Order Entry',
    category: 'Enhancement Request',
    priority: 'Low',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: false,
      description: 'Missing specimen source delays culture setup. Current workflow continues with phone clarification.',
      workaround: 'Microbiology calls the ordering unit to confirm specimen source before setup.',
    },
    createdAt: '2026-12-01 10:15',
    steps: [
      { at: '2026-12-01 14:00', kind: 'assign', analystId: TINASHE, by: TADIWA },
      {
        at: '2026-12-02 09:30',
        kind: 'note',
        by: TINASHE,
        title: 'Governance review requested',
        detail:
          'Change affects all culture orders across departments. Added to the 12/10 Clinical Informatics Governance Committee agenda for approval before build.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1011',
    title: 'Imaging orders not transmitting from EHR to radiology system',
    description:
      'No new imaging orders have appeared on radiology worklists since about 05:30. Orders are signed in the EHR but are not reaching the radiology information system, including a stroke-alert CT ordered from the ED this morning.',
    requester: 'Tanaka Hove',
    requesterRole: 'CT Lead Technologist',
    department: 'Radiology',
    application: 'Radiology',
    module: 'Imaging Order Interface (ORM)',
    category: 'Interface / HL7',
    priority: 'Critical',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        'Imaging orders from the ED, inpatient units, and clinics are not reaching radiology worklists, delaying time-sensitive imaging including stroke and trauma CT.',
      workaround: 'Radiology downtime procedure active: paper requisitions and phone notification for STAT and ED imaging.',
    },
    createdAt: '2026-12-05 06:52',
    steps: [
      { at: '2026-12-05 06:56', kind: 'assign', analystId: FARAI },
      { at: '2026-12-05 06:57', kind: 'status', to: 'In Progress', by: FARAI },
      {
        at: '2026-12-05 07:08',
        kind: 'note',
        by: FARAI,
        title: 'Interface channel reviewed',
        detail:
          "Imaging order channel is connected and sending. Every order since 05:28 received an application error acknowledgment (MSA-1 = AE): 'Procedure code not found'.",
      },
      {
        at: '2026-12-05 07:22',
        kind: 'note',
        by: FARAI,
        title: 'Change history checked',
        detail:
          "Radiology system vendor applied a scheduled upgrade from 04:30 to 05:15. Rejected procedure codes match the EHR order catalog; the radiology system's procedure table appears to have been replaced during the upgrade.",
      },
      {
        at: '2026-12-05 07:31',
        kind: 'escalate',
        by: FARAI,
        destination: 'Vendor Support',
        reason: 'procedure code table changed during radiology system upgrade',
        notes:
          'Opened a priority-1 case with the radiology system vendor requesting restoration of the procedure code table. Interface engine is holding 86 rejected orders for resend once codes are restored.',
        externalReference: 'VND-604417',
      },
      {
        at: '2026-12-05 07:45',
        kind: 'note',
        by: FARAI,
        title: 'Rejected orders tracked',
        detail:
          'List of 86 rejected orders shared with radiology leadership to reconcile against downtime requisitions so no exam is performed twice when orders are resent.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1012',
    title: 'New medication orders not reaching pharmacy verification queue',
    description:
      'Inpatient medication orders signed in the EHR since approximately 12:40 are not appearing in the pharmacy verification queue. Nurses are calling pharmacy about medications that have not been verified or dispensed.',
    requester: 'Dr. Fadzai Marufu',
    requesterRole: 'Inpatient Clinical Pharmacist',
    department: 'Pharmacy',
    application: 'Pharmacy',
    module: 'Medication Order Interface (RDE)',
    category: 'Interface / HL7',
    priority: 'Critical',
    impact: {
      scope: 'Organization-wide',
      patientCareImpact: true,
      description:
        'Inpatient medication orders for all units cannot be verified or dispensed, delaying medication administration.',
      workaround: 'Pharmacy working from a printed EHR new-orders report and processing STAT and first doses manually.',
    },
    createdAt: '2026-12-04 13:10',
    steps: [
      { at: '2026-12-04 13:14', kind: 'assign', analystId: TADIWA },
      { at: '2026-12-04 13:15', kind: 'status', to: 'In Progress', by: TADIWA },
      {
        at: '2026-12-04 13:24',
        kind: 'note',
        by: TADIWA,
        title: 'Interface queue reviewed',
        detail:
          'Pharmacy order channel stopped processing at 12:38. A single RDE^O11 message at the head of the queue is failing repeatedly, with 214 orders queued behind it.',
      },
      {
        at: '2026-12-04 13:41',
        kind: 'note',
        by: TADIWA,
        title: 'Failing message analyzed',
        detail:
          'A free-text administration instruction contains an unescaped field delimiter, which the pharmacy system rejects as a malformed segment. The channel retries failed messages indefinitely, blocking everything behind it.',
      },
      {
        at: '2026-12-04 13:50',
        kind: 'note',
        by: TADIWA,
        title: 'Queue released',
        detail: 'Failing message moved to the error queue. Channel resumed and processed the 214 queued orders by 14:12.',
      },
      {
        at: '2026-12-04 14:35',
        kind: 'note',
        by: TADIWA,
        title: 'Orders reconciled with pharmacy',
        detail:
          'Pharmacy identified 9 orders already processed manually during the outage and discontinued the interfaced duplicates. The failed order was entered manually by pharmacy.',
      },
      {
        at: '2026-12-04 14:55',
        kind: 'note',
        by: TADIWA,
        title: 'Order flow verified',
        detail:
          'Test orders for a synthetic test patient reached the verification queue within seconds. Pharmacy confirmed normal order flow.',
      },
      {
        at: '2026-12-04 15:02',
        kind: 'resolve',
        by: TADIWA,
        validatedAt: '2026-12-04 14:55',
        rootCause:
          'A medication order containing an unescaped HL7 delimiter in a free-text field was rejected by the pharmacy system. The interface channel retried the failed message indefinitely, blocking all later orders.',
        resolutionSummary:
          'Moved the failing message to the error queue, released the channel, and processed 214 queued orders. Pharmacy reconciled orders handled manually during the outage to prevent duplicate dispensing. Change request submitted to escape delimiters in outbound free text and cap retries before error-queuing a message.',
        validationPerformed:
          'Test orders for a synthetic test patient reached the pharmacy verification queue within seconds. Queue depth confirmed at 0. Pharmacy confirmed normal order flow and completed reconciliation of outage-period orders.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1013',
    title: 'ED tracking board not displaying new patient arrivals',
    description:
      'Patients registered in the ED since about 06:00 are not showing on the department tracking board. Patients registered earlier are still displayed. Triage nurses cannot see who is waiting to be triaged.',
    requester: 'Nyarai Masuku',
    requesterRole: 'ED Charge Nurse',
    department: 'Emergency Department',
    application: 'EHR',
    module: 'ED Tracking Board',
    category: 'EHR Application',
    priority: 'High',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description:
        'ED staff cannot see newly arrived patients on the tracking board, increasing the risk of delayed triage during the morning volume increase.',
      workaround: 'Charge nurse monitoring the ED arrivals report and assigning triage from the registration census.',
    },
    createdAt: '2026-12-05 07:20',
    steps: [
      { at: '2026-12-05 07:24', kind: 'assign', analystId: TENDAI, by: TADIWA },
      { at: '2026-12-05 07:26', kind: 'status', to: 'In Progress', by: TENDAI },
      {
        at: '2026-12-05 07:40',
        kind: 'note',
        by: TENDAI,
        title: 'Issue reproduced',
        detail:
          'Confirmed on three ED workstations. New patients have correct ED encounters and arrival status in the EHR; only the tracking board view excludes them.',
      },
      {
        at: '2026-12-05 08:05',
        kind: 'note',
        by: TENDAI,
        title: 'Configuration change identified',
        detail:
          "The 05:45 configuration migration updated the tracking board location filter. New ED encounters receive location code 'ED-ARRV' from the 11/30 ED location restructure, which the updated filter does not include.",
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1014',
    title: 'Urine culture still showing as preliminary after finalization',
    description:
      'A urine culture with susceptibility results still displays as Preliminary in the EHR. Microbiology confirmed by phone that the culture was finalized yesterday. Infection prevention needs the final status for surveillance reporting.',
    requester: 'Chiedza Mlambo',
    requesterRole: 'Infection Prevention Nurse',
    department: 'Nursing',
    application: 'Laboratory Results',
    module: 'Microbiology Result Reporting',
    category: 'LIS',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: false,
      description:
        'Final culture status is not reflected in the chart, affecting infection surveillance reporting. Clinicians may wait for a final result that already exists.',
      workaround: 'Microbiology confirming final status by phone.',
    },
    createdAt: '2026-11-24 10:05',
    steps: [
      { at: '2026-11-24 10:20', kind: 'assign', analystId: RUTENDO, by: TADIWA },
      { at: '2026-11-24 10:28', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-11-24 10:40',
        kind: 'note',
        by: RUTENDO,
        title: 'LIS result status reviewed',
        detail:
          'Susceptibility was corrected on 11/23. The correction was saved but not verified, so the LIS still holds the culture at preliminary status and no final result was sent.',
      },
      {
        at: '2026-11-24 10:55',
        kind: 'note',
        by: RUTENDO,
        title: 'Interface history checked',
        detail: 'Only a preliminary ORU (OBR-25 = P) was sent for this culture. No errors in the results channel.',
      },
      {
        at: '2026-11-24 11:20',
        kind: 'note',
        by: RUTENDO,
        title: 'Result verified by microbiology',
        detail: 'Microbiology technologist verified the corrected susceptibility. Final ORU (OBR-25 = F) sent and acknowledged.',
      },
      {
        at: '2026-11-24 11:35',
        kind: 'resolve',
        by: RUTENDO,
        validatedAt: '2026-11-24 11:30',
        rootCause:
          'User workflow: a corrected susceptibility result was saved but not verified in the LIS, so the culture remained preliminary and no final result was transmitted.',
        resolutionSummary:
          'Microbiology verified the corrected result and the final result transmitted to the EHR. The microbiology supervisor reviewed the save-versus-verify workflow with bench staff and added a pending-verification worklist check to shift handoff.',
        validationPerformed:
          'Confirmed the culture and susceptibility panel display as Final in the EHR with the corrected interpretation. Ran the LIS pending-verification report for microbiology; no other cultures were left saved but unverified.',
      },
      {
        at: '2026-11-25 09:00',
        kind: 'close',
        by: RUTENDO,
        comment: 'infection prevention confirmed final status',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1015',
    title: 'Hematology analyzer results not reaching the LIS after middleware update',
    description:
      'Since about 02:15, CBC results from both hematology analyzers are not appearing in the LIS pending-verification list. The analyzers show the results as sent and are running normally. STAT CBCs from the ED and ICU are waiting for results.',
    requester: 'Kudakwashe Marange',
    requesterRole: 'Night Shift Hematology Lead Technologist',
    department: 'Laboratory',
    application: 'LIS',
    module: 'Instrument Interfaces',
    category: 'LIS',
    priority: 'High',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        'No automated hematology results are reaching the LIS, so CBC results for the ED, ICU and inpatient units are delayed.',
      workaround:
        'Hematology downtime procedure: STAT CBCs resulted by manual entry from analyzer printouts, with a second technologist checking each entry; routine work held.',
    },
    createdAt: '2026-11-20 02:40',
    steps: [
      { at: '2026-11-20 02:48', kind: 'assign', analystId: RUTENDO },
      { at: '2026-11-20 02:50', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-11-20 02:55',
        kind: 'priority',
        to: 'Critical',
        by: RUTENDO,
        reason: 'All automated hematology results have stopped; ED and ICU STAT CBCs are affected.',
      },
      {
        at: '2026-11-20 03:05',
        kind: 'note',
        by: RUTENDO,
        title: 'Analyzer to middleware checked',
        detail:
          "Both analyzers show results sent and acknowledged by the middleware. The middleware has received 142 results since 02:12, all in status 'Pending host send'. Analyzer to middleware is working; middleware to LIS is not.",
      },
      {
        at: '2026-11-20 03:20',
        kind: 'note',
        by: RUTENDO,
        title: 'Middleware to LIS connection reviewed',
        detail:
          "A middleware software update was installed at 02:00 in the scheduled window. The update replaced the middleware's LIS host connection settings with vendor defaults, so its connections to the LIS instrument-interface listener are refused.",
      },
      {
        at: '2026-11-20 03:25',
        kind: 'note',
        by: RUTENDO,
        title: 'Downtime results protected',
        detail:
          'The night lead started the hematology downtime procedure at 02:45; 21 STAT CBCs have been resulted by manual entry. Agreed that queued instrument results for those accessions will be held for comparison, not filed automatically, so verified manual results are not overwritten or duplicated.',
      },
      {
        at: '2026-11-20 03:40',
        kind: 'note',
        by: RUTENDO,
        title: 'Host connection restored',
        detail:
          'Host connection settings restored from the pre-update configuration backup with the middleware vendor. The connection to the LIS is established, and a single test accession filed correctly before the queue was released.',
      },
      {
        at: '2026-11-20 03:55',
        kind: 'note',
        by: RUTENDO,
        title: 'Queue released in a controlled order',
        detail:
          'Released the 121 queued results for accessions not resulted manually; all filed to the LIS pending-verification list. Technologists compared the 21 held instrument results with the manual entries; all matched, so the held results were discarded in the middleware and no corrected reports were needed.',
      },
      {
        at: '2026-11-20 04:20',
        kind: 'resolve',
        by: RUTENDO,
        validatedAt: '2026-11-20 04:10',
        rootCause:
          "The 02:00 middleware software update replaced the middleware's LIS host connection settings with vendor defaults. The middleware kept receiving results from both analyzers but could not send them to the LIS, so results queued in the middleware.",
        resolutionSummary:
          'Restored the host connection settings from the pre-update backup, released 121 queued results to the LIS and reconciled 21 manually entered STAT results against the held instrument results (all matched; no corrections needed). The middleware vendor documented the settings reset, and a host connection check was added to the post-update checklist.',
        validationPerformed:
          'Ran controls and synthetic test specimens on both analyzers; results reached the LIS pending-verification list with matching values and flags. Confirmed the middleware queue was empty and no accession had two result versions. The night lead confirmed normal hematology workflow and ended the downtime procedure at 04:10.',
      },
      {
        at: '2026-11-20 10:00',
        kind: 'close',
        by: RUTENDO,
        comment: 'hematology supervisor reviewed the downtime reconciliation',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1016',
    title: 'Real-time insurance eligibility checks timing out at registration',
    description:
      'Insurance eligibility checks from the registration screen are timing out on about half of attempts since this morning. Staff are retrying several times per patient, increasing wait times at outpatient check-in.',
    requester: 'Kudzai Gwenzi',
    requesterRole: 'Patient Access Representative',
    department: 'Registration',
    application: 'Patient Registration',
    module: 'Real-Time Eligibility Verification',
    category: 'EHR Application',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: false,
      description:
        'Longer check-in times at outpatient registration desks and increased risk of eligibility-related claim denials.',
      workaround: 'Staff retry the check or verify eligibility through the payer web portal.',
    },
    createdAt: '2026-11-30 09:20',
    steps: [
      { at: '2026-11-30 09:45', kind: 'assign', analystId: SIMBARASHE, by: TADIWA },
      { at: '2026-11-30 10:00', kind: 'status', to: 'In Progress', by: SIMBARASHE },
      {
        at: '2026-11-30 10:30',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Timeouts analyzed',
        detail:
          '47% of eligibility requests since 07:00 timed out after 30 seconds waiting for the clearinghouse. Requests are formatted correctly; no errors logged by the registration application.',
      },
      {
        at: '2026-11-30 11:10',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Clearinghouse contacted',
        detail:
          'Clearinghouse confirmed degraded response times for a subset of payers following a platform change on 11/29 and opened a case on its side.',
      },
      {
        at: '2026-11-30 11:15',
        kind: 'status',
        to: 'Pending',
        by: SIMBARASHE,
        reason: 'awaiting clearinghouse fix',
      },
      {
        at: '2026-12-03 16:00',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Vendor update received',
        detail:
          "Clearinghouse fix scheduled for its 12/06 maintenance window. Timeout rate has decreased to about 20%. Will re-test after the window.",
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1017',
    title: 'Hospitalist unable to sign progress notes and discharge summaries',
    description:
      "When signing notes, I receive 'Your signing authority is not active.' I can create and save notes but cannot sign them. Several progress notes and two discharge summaries are waiting for signature.",
    requester: 'Dr. Tafadzwa Nyoni',
    requesterRole: 'Hospitalist',
    department: 'Hospital Medicine',
    application: 'Clinical Documentation',
    module: 'Provider Notes / Electronic Signature',
    category: 'Access / Security',
    priority: 'Medium',
    impact: {
      scope: 'Single User',
      patientCareImpact: true,
      description:
        'Unsigned discharge summaries delay information sent to follow-up providers; unsigned notes are not final for the care team.',
      workaround: 'Notes saved as pended; discharge details communicated verbally at handoff.',
    },
    createdAt: '2026-12-04 08:15',
    steps: [
      { at: '2026-12-04 08:30', kind: 'assign', analystId: SIMBARASHE, by: TADIWA },
      { at: '2026-12-04 08:34', kind: 'status', to: 'In Progress', by: SIMBARASHE },
      {
        at: '2026-12-04 08:50',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Provider security reviewed',
        detail:
          "Signing authority end date was 12/03, the end of the prior reappointment period. Medical staff office confirmed reappointment was approved on 11/28, but the EHR provider record was not updated.",
      },
      {
        at: '2026-12-04 09:05',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Signing authority updated',
        detail: 'End date extended to the new reappointment period per medical staff office confirmation.',
      },
      {
        at: '2026-12-04 09:20',
        kind: 'resolve',
        by: SIMBARASHE,
        validatedAt: '2026-12-04 09:15',
        rootCause:
          'Provider signing authority expired at the end of the previous reappointment period because the approved reappointment was not entered in the EHR provider record.',
        resolutionSummary:
          "Extended the provider's signing authority to the new reappointment end date based on medical staff office confirmation. Medical staff office asked to add the EHR provider-record update to its reappointment checklist.",
        validationPerformed:
          'Provider signed a pended progress note and a discharge summary successfully while on the phone with the analyst. Report of providers with signing authority expiring in the next 30 days showed no other approved reappointments missing from the EHR.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1018',
    title: 'Emergency Department troponin turnaround rising on laboratory TAT report',
    description:
      'The daily laboratory turnaround-time report shows order-to-result time for ED troponin rising by about 20 minutes since 11/30, while other ED chemistry tests are unchanged. ED leadership asked for the weekly turnaround review whether the delay is in the laboratory, the analyzers or the EHR.',
    requester: 'Blessing Chigumba',
    requesterRole: 'Laboratory Operations Manager',
    department: 'Laboratory',
    application: 'Reporting',
    module: 'Laboratory Turnaround Time Report',
    category: 'Reporting',
    priority: 'Low',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description: 'ED troponin results are reaching ED clinicians later than before, which can delay decisions for chest-pain patients.',
      workaround: 'Chemistry processing every ED troponin specimen as STAT on receipt, whatever priority the LIS shows.',
    },
    createdAt: '2026-12-02 15:10',
    steps: [
      { at: '2026-12-03 08:30', kind: 'assign', analystId: TINASHE, by: TADIWA },
      { at: '2026-12-03 09:00', kind: 'status', to: 'In Progress', by: TINASHE },
      {
        at: '2026-12-03 10:20',
        kind: 'note',
        by: TINASHE,
        title: 'Turnaround split by stage',
        detail:
          'Compared ED troponin timestamps for 11/23–11/29 and 11/30–12/02, stage by stage: order to collection, collection to laboratory receipt, receipt to analyzer result, result to verification, verification to interface send, and interface send to EHR filing. Only receipt to result increased. The interface and EHR filing stages take under a minute in both periods.',
      },
      {
        at: '2026-12-03 11:05',
        kind: 'note',
        by: TINASHE,
        title: 'Specimen priority checked',
        detail:
          'Troponins ordered from the new ED chest-pain order panel (live 11/30) arrive in the LIS as Routine and wait in the routine queue on the chemistry line. Troponins ordered on their own still arrive as STAT.',
      },
      {
        at: '2026-12-03 11:20',
        kind: 'priority',
        to: 'High',
        by: TINASHE,
        reason: 'ED troponins from the new order panel are being processed as routine work; ED leadership and the laboratory director informed.',
      },
      {
        at: '2026-12-03 11:50',
        kind: 'note',
        by: TINASHE,
        title: 'Order message reviewed with the interface team',
        detail:
          'The new panel sends priority code A (ASAP) in the order message. The inbound order interface translates only S (STAT) and R (Routine) and treats any other code as Routine. Interim: chemistry processing all ED troponins as STAT on receipt.',
      },
      {
        at: '2026-12-04 11:00',
        kind: 'note',
        by: TINASHE,
        title: 'Priority translation in testing',
        detail:
          'The interface team added A to the STAT translation in TEST, and synthetic orders from the panel now arrive in the TEST LIS as STAT. ED informatics is reviewing whether the panel should send S instead.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1019',
    title: 'Barcode scanners not reading patient wristbands during medication administration',
    description:
      'Handheld scanners on ICU medication carts are not reading patient wristbands. Medication barcodes scan normally. Started with the new wristband supply delivered this morning. Nurses are using the manual override, which requires a documented reason each time.',
    requester: 'Ropafadzo Machingura',
    requesterRole: 'ICU Registered Nurse',
    department: 'Nursing',
    application: 'Pharmacy',
    module: 'Barcode Medication Administration (BCMA)',
    category: 'Hardware / Peripheral',
    priority: 'High',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description:
        'Wristband scanning is being bypassed for ICU medication administration, removing a key patient-identification safety check.',
      workaround: 'Manual override with two-nurse patient identification verification per policy.',
    },
    createdAt: '2026-12-05 07:58',
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1020',
    title: 'Critical laboratory results not triggering EHR critical-result alerts',
    description:
      "An ED physician received the laboratory's phone call for a critical potassium result, but no critical-result alert appeared in the EHR and the result shows only as abnormal. ED nurses report the same for two other critical results this evening.",
    requester: 'Dr. Panashe Rusike',
    requesterRole: 'Emergency Medicine Physician',
    department: 'Emergency Department',
    application: 'Laboratory Results',
    module: 'Critical Result Notification',
    category: 'Configuration',
    priority: 'High',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        "The EHR's critical-result alert is not firing, so clinicians rely only on the laboratory's phone call and may not see a result's critical status when reviewing results.",
      workaround:
        'Laboratory phone notification with read-back continues for every critical result. Nursing and medical leadership told that EHR alerts are not firing.',
    },
    createdAt: '2026-12-04 19:45',
    steps: [
      { at: '2026-12-04 19:55', kind: 'assign', analystId: TADIWA },
      { at: '2026-12-04 20:00', kind: 'status', to: 'In Progress', by: TADIWA },
      {
        at: '2026-12-04 20:25',
        kind: 'note',
        by: TADIWA,
        title: 'Laboratory side confirmed',
        detail:
          'The three results are flagged critical in the LIS, and each phone notification is documented with read-back. The laboratory notification process is working.',
      },
      {
        at: '2026-12-04 20:50',
        kind: 'note',
        by: TADIWA,
        title: 'Result messages compared',
        detail:
          'Since the LIS upgrade on 12/03, critical results are sent with abnormal flag HH or LL in OBX-8. Before the upgrade the LIS sent AA for every critical result. The messages are valid HL7, and the change is listed in the upgrade release notes.',
      },
      {
        at: '2026-12-04 21:15',
        kind: 'note',
        by: TADIWA,
        title: 'EHR alert rule reviewed',
        detail:
          'The EHR critical-result alert rule fires only on AA. Results flagged HH or LL file normally and display as abnormal, but no alert is created. 29 critical results since 12/03 were affected; the laboratory call log shows a documented phone notification for each.',
      },
      {
        at: '2026-12-05 06:40',
        kind: 'note',
        by: TADIWA,
        title: 'Rule change in testing',
        detail:
          'Alert rule updated in TEST to fire on AA, HH and LL. Synthetic critical results with each flag created alerts for the ordering provider and the assigned nurse. Emergency change requested for 08:30.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1021',
    title: 'Laboratory result comments truncated when displayed in the EHR',
    description:
      'A physician office called because a coagulation result comment in the EHR ends mid-sentence. The full comment displays in the LIS. Long interpretive comments appear to be cut off after a fixed length.',
    requester: 'Susan Garande',
    requesterRole: 'Laboratory Client Services Representative',
    department: 'Laboratory',
    application: 'Interface Engine',
    module: 'Outbound Results Interface (ORU^R01)',
    category: 'Interface / HL7',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: true,
      description: 'Clinicians may miss part of an interpretive comment, such as specimen-quality or interference notes.',
      workaround: 'Laboratory client services reading full comments to providers on request.',
    },
    createdAt: '2026-12-04 11:45',
    steps: [{ at: '2026-12-04 12:10', kind: 'assign', analystId: FARAI, by: TADIWA }],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1022',
    title: 'Chemistry auto-verification holding all basic metabolic panels',
    description:
      'Since 05:30, every basic metabolic panel is being held for manual review instead of auto-verifying. Technologists are verifying each panel manually and ED and inpatient chemistry turnaround times are increasing.',
    requester: 'Tonderai Mandaza',
    requesterRole: 'Chemistry Section Supervisor',
    department: 'Laboratory',
    application: 'LIS',
    module: 'Auto-Verification Rules',
    category: 'Configuration',
    priority: 'High',
    impact: {
      scope: 'Multiple Departments',
      patientCareImpact: true,
      description:
        'Chemistry turnaround times are increasing for ED and inpatient basic metabolic panels as technologists are diverted to manual verification.',
      workaround: 'Technologists manually reviewing and verifying held panels, prioritizing STAT and ED specimens.',
    },
    createdAt: '2026-12-05 06:10',
    steps: [
      { at: '2026-12-05 06:18', kind: 'assign', analystId: RUTENDO },
      { at: '2026-12-05 06:20', kind: 'status', to: 'In Progress', by: RUTENDO },
      {
        at: '2026-12-05 06:42',
        kind: 'note',
        by: RUTENDO,
        title: 'Hold reason reviewed',
        detail:
          "All held panels show 'delta check failed – no prior result available', including patients with recent prior results.",
      },
      {
        at: '2026-12-05 07:15',
        kind: 'note',
        by: RUTENDO,
        title: 'Rule change identified',
        detail:
          'The delta-check rule was edited on 12/04 to add a new calcium reagent test code. The prior-result lookup now references only the new code, so no prior result is found and every panel fails.',
      },
      {
        at: '2026-12-05 07:50',
        kind: 'note',
        by: RUTENDO,
        title: 'Corrected rule in testing',
        detail:
          'Corrected rule built in TEST to look up prior results under both the previous and new calcium codes. Testing with synthetic specimens before requesting emergency change approval.',
      },
    ],
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1023',
    title: 'Newly approved formulary medication not appearing in order search',
    description:
      'A medication approved by the Pharmacy & Therapeutics Committee was added to the formulary on 12/03, but providers cannot find it in medication order search. Pharmacy is receiving calls from providers who want to order it.',
    requester: 'Anesu Kanengoni',
    requesterRole: 'Pharmacy Informatics Pharmacist',
    department: 'Pharmacy',
    application: 'Pharmacy',
    module: 'Formulary / Medication Order Catalog',
    category: 'Configuration',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: false,
      description: 'Providers cannot order the new formulary medication electronically.',
      workaround: 'Providers ordering a therapeutic alternative or contacting pharmacy for guidance.',
    },
    createdAt: '2026-12-05 07:35',
  },
  // -------------------------------------------------------------------------
  {
    id: 'INC-1024',
    title: 'Scanned outpatient documents filing to the wrong encounter',
    description:
      "Scanned consent forms and outside records from batch indexing are filing to each patient's most recent encounter instead of the encounter selected during indexing. Documents are on the correct patient but the wrong visit.",
    requester: 'Memory Chakanyuka',
    requesterRole: 'HIM Document Imaging Specialist',
    department: 'Health Information Management',
    application: 'Clinical Documentation',
    module: 'Document Imaging / Indexing',
    category: 'Clinical Workflow',
    priority: 'Medium',
    impact: {
      scope: 'Multiple Users',
      patientCareImpact: false,
      description:
        'Documents are harder to locate for the relevant visit and must be re-filed by HIM, increasing correction workload.',
      workaround: 'HIM reviewing each batch after indexing and re-filing misfiled documents.',
    },
    createdAt: '2026-12-01 13:30',
    steps: [
      { at: '2026-12-01 13:55', kind: 'assign', analystId: TINASHE, by: TADIWA },
      { at: '2026-12-01 14:10', kind: 'status', to: 'In Progress', by: TINASHE },
      {
        at: '2026-12-01 14:45',
        kind: 'note',
        by: TINASHE,
        title: 'Indexing workflow reviewed',
        detail:
          'Encounter captured from the barcode cover sheet is not retained when the batch is released. The batch profile then defaults the blank encounter to the most recent visit.',
      },
      {
        at: '2026-12-02 10:20',
        kind: 'note',
        by: TINASHE,
        title: 'Batch profile corrected',
        detail:
          'Profile updated to keep the cover-sheet encounter on release. Default-to-most-recent disabled; documents without an encounter now route to the HIM review queue.',
      },
      {
        at: '2026-12-02 14:40',
        kind: 'resolve',
        by: TINASHE,
        validatedAt: '2026-12-02 14:30',
        rootCause:
          "The batch indexing profile defaulted the encounter to the patient's most recent visit and did not retain the encounter captured from the barcode cover sheet when the batch was released.",
        resolutionSummary:
          'Updated the batch indexing profile to keep the cover-sheet encounter and to send documents without an encounter to the HIM review queue instead of defaulting. HIM re-filed 58 affected documents from 11/24 to 12/01.',
        validationPerformed:
          'Scanned a test batch of synthetic documents with cover sheets for three different encounters; each filed to the correct encounter. A batch without an encounter routed to the HIM review queue as expected. HIM supervisor confirmed the re-filing audit.',
      },
    ],
  },
];

export const seedTickets: Ticket[] = ticketSeeds.map(buildTicket);
