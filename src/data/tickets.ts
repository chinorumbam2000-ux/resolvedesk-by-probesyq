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

const seeds: TicketSeed[] = [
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
    title: 'Incorrect alkaline phosphatase reference range displayed for pediatric patients',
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
          '37 pediatric alkaline phosphatase results verified since 12/01 displayed the adult range. Laboratory medical director notified and approved the interim result comment.',
      },
      {
        at: '2026-12-04 16:45',
        kind: 'note',
        by: RUTENDO,
        title: 'Corrected build prepared in TEST',
        detail:
          'Pediatric age bands rebuilt in the TEST environment from the approved range table. Validation across all age bands scheduled with chemistry for the morning of 12/05.',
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
    title: 'Clinician unable to place Hemoglobin A1c order from clinic visit',
    description:
      "When ordering Hemoglobin A1c during an outpatient visit, the order displays 'This orderable is not available for the current encounter type' and cannot be signed. Other laboratory orders work normally. Started this week and affects at least two endocrinology providers.",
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
      description: 'Providers cannot order Hemoglobin A1c electronically from clinic visits.',
      workaround: 'Providers using a paper laboratory requisition, which adds manual steps and transcription risk.',
    },
    createdAt: '2026-12-04 16:05',
    steps: [{ at: '2026-12-04 16:30', kind: 'assign', analystId: TENDAI, by: TADIWA }],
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
    title: 'Float pool nurse requests Labor & Delivery documentation access',
    description:
      'I have completed Labor & Delivery cross-training and am scheduled to float to L&D starting 12/14. My current role does not include L&D flowsheets or the delivery summary. Requesting access before my first scheduled shift.',
    requester: 'Rudo Shumba',
    requesterRole: 'Float Pool Registered Nurse',
    department: 'Nursing',
    application: 'User Access',
    module: 'EHR Role-Based Security',
    category: 'Access / Security',
    priority: 'Low',
    impact: {
      scope: 'Single User',
      patientCareImpact: false,
      description: "No current impact. Access is needed before the employee's first L&D shift on 12/14.",
      workaround: null,
    },
    createdAt: '2026-12-02 11:20',
    steps: [
      { at: '2026-12-02 13:05', kind: 'assign', analystId: SIMBARASHE, by: TADIWA },
      { at: '2026-12-02 13:20', kind: 'status', to: 'In Progress', by: SIMBARASHE },
      {
        at: '2026-12-02 13:30',
        kind: 'note',
        by: SIMBARASHE,
        title: 'Access request reviewed',
        detail:
          "Requested role 'RN – Labor & Delivery (Float)' requires L&D nurse manager approval and confirmation of completed cross-training competencies.",
      },
      {
        at: '2026-12-02 13:34',
        kind: 'status',
        to: 'Pending',
        by: SIMBARASHE,
        reason: 'awaiting L&D nurse manager approval',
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
    title: 'Fall-risk section missing from nursing admission assessment',
    description:
      'Since the admission assessment update on 11/10, the fall-risk screening section does not appear for patients admitted to 4 West. Other units see it normally. Nurses are using a separate form, so the screening does not flow into the care plan.',
    requester: 'Ruvimbo Tshuma',
    requesterRole: 'Nurse Manager, 4 West Medical-Surgical',
    department: 'Nursing',
    application: 'Clinical Documentation',
    module: 'Nursing Admission Assessment',
    category: 'Configuration',
    priority: 'Medium',
    impact: {
      scope: 'Single Department',
      patientCareImpact: true,
      description:
        'Fall-risk screening is not captured in the admission assessment on one unit, so fall-prevention interventions are not added to the care plan automatically.',
      workaround: 'Nurses completing the standalone fall-risk form and adding interventions to the care plan manually.',
    },
    createdAt: '2026-11-12 08:30',
    steps: [
      { at: '2026-11-12 08:52', kind: 'assign', analystId: TINASHE, by: TADIWA },
      { at: '2026-11-12 09:05', kind: 'status', to: 'In Progress', by: TINASHE },
      {
        at: '2026-11-12 09:40',
        kind: 'note',
        by: TINASHE,
        title: 'Issue reproduced',
        detail: 'Reproduced for a 4 West admission in a read-only view. Section displays for other medical-surgical units.',
      },
      {
        at: '2026-11-12 10:15',
        kind: 'note',
        by: TINASHE,
        title: 'Display rule reviewed',
        detail:
          "The section's display rule is limited to a list of inpatient unit codes copied from the previous form version. It still lists 4 West's retired unit code, not the code assigned after the unit renumbering.",
      },
      {
        at: '2026-11-12 14:30',
        kind: 'note',
        by: TINASHE,
        title: 'Correction built and tested',
        detail:
          'Display rule updated in TEST with the current 4 West unit code; section displays and interventions populate the care plan. Approved for the evening build migration.',
      },
      {
        at: '2026-11-13 07:45',
        kind: 'note',
        by: TINASHE,
        title: 'Post-migration check completed',
        detail:
          'After migration, two 4 West nurses completed admission assessments on synthetic test patients; the section displayed and interventions populated the care plan.',
      },
      {
        at: '2026-11-13 08:00',
        kind: 'resolve',
        by: TINASHE,
        validatedAt: '2026-11-13 07:45',
        rootCause:
          "The fall-risk section's display rule referenced a retired unit code for 4 West. The rule was copied forward when the admission assessment was updated, hiding the section for that unit.",
        resolutionSummary:
          'Updated the display rule to the current 4 West unit code and migrated the change through the standard build process. Reviewed the other display rules on the form for retired unit codes; none found.',
        validationPerformed:
          'Tested in TEST and production with synthetic test patients. Two 4 West nurses confirmed the section displays and interventions populate the care plan. Nurse manager confirmed the standalone form can be retired.',
      },
      {
        at: '2026-11-14 10:00',
        kind: 'close',
        by: TINASHE,
        comment: 'nurse manager confirmed resolution',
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
    title: 'Daily laboratory turnaround-time report missing Emergency Department orders',
    description:
      'The daily laboratory turnaround-time report has not included any Emergency Department orders since 11/30. Inpatient and outpatient data look complete. The report is used for the weekly ED turnaround review with ED leadership.',
    requester: 'Blessing Chigumba',
    requesterRole: 'Laboratory Operations Manager',
    department: 'Laboratory',
    application: 'Reporting',
    module: 'Laboratory Turnaround Time Report',
    category: 'Reporting',
    priority: 'Low',
    impact: {
      scope: 'Single Department',
      patientCareImpact: false,
      description:
        'Laboratory leadership cannot review ED turnaround times for the weekly operations meeting. No impact on result delivery.',
      workaround: 'Analyst can run an ad hoc ED turnaround extract on request.',
    },
    createdAt: '2026-12-02 15:10',
    steps: [
      { at: '2026-12-03 08:30', kind: 'assign', analystId: TINASHE, by: TADIWA },
      { at: '2026-12-03 09:00', kind: 'status', to: 'In Progress', by: TINASHE },
      {
        at: '2026-12-03 10:20',
        kind: 'note',
        by: TINASHE,
        title: 'Report logic reviewed',
        detail:
          "Report selects ED orders by patient location code. The 11/30 ED location restructure added 'ED-ARRV' and three treatment-zone codes; the report filter still lists only the retired codes.",
      },
      {
        at: '2026-12-04 11:00',
        kind: 'note',
        by: TINASHE,
        title: 'Updated report in testing',
        detail:
          "Filter changed to use the 'All ED locations' grouping instead of individual codes. Comparing test output against a manual extract for 11/30–12/03.",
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
    title: 'Add repeat lactate order to ED sepsis order set',
    description:
      'Requesting that the ED sepsis order set include a pre-selected repeat lactate, timed 2–4 hours after the initial draw, when the initial lactate is elevated. Physicians currently order the repeat separately and it is sometimes missed during busy shifts.',
    requester: 'Dr. Panashe Rusike',
    requesterRole: 'Emergency Medicine Physician',
    department: 'Emergency Department',
    application: 'Orders',
    module: 'Order Sets',
    category: 'Enhancement Request',
    priority: 'Low',
    impact: {
      scope: 'Single Department',
      patientCareImpact: false,
      description: 'Workflow improvement to support sepsis bundle compliance. No current system defect.',
      workaround: 'Physicians place the repeat lactate as a separate order.',
    },
    createdAt: '2026-12-04 18:30',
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

export const seedTickets: Ticket[] = seeds.map(buildTicket);
