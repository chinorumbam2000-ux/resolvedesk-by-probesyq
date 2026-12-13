/** Shared test fixtures (synthetic). */
import type { TicketDraft } from '../utils/ticketIntake';

/** A complete, valid Create Ticket submission. */
export const VALID_DRAFT: TicketDraft = {
  requesterName: '  Tafara Madziva ',
  requesterRole: 'Nurse',
  requesterRoleOther: '',
  department: 'Nursing',
  title: 'Vital signs flowsheet not saving on 5 East',
  description: 'Vital signs entered on the flowsheet disappear after selecting Save. Started around 07:30 today.',
  application: 'Clinical Documentation',
  module: 'Flowsheets / Vital Signs',
  category: 'Clinical Workflow',
  impactScope: 'Single Department',
  patientCareImpact: 'yes',
  impactDescription: 'Nurses on 5 East are charting vital signs on paper and re-entering them later.',
  workaround: '',
  priority: 'High',
};
