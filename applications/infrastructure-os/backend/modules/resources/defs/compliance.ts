import { CHECK, DATE, MONEY, REF, SELECT, T, TA, type ResourceDef } from '../types.js';

/**
 * Statutory approvals, NOCs and registrations for an Indian construction
 * project. Rows are project-scoped so the same requirement can be at a
 * different stage on each project, with its own authority file number,
 * evidence, validity and owner.
 *
 * This register tracks submissions and approvals; it does not replace the
 * sanctioning authority's approval or a legal/compliance review.
 */
export const complianceResources: ResourceDef[] = [
  {
    key: 'compliance-items',
    table: 'project_compliance_items',
    label: 'India Compliance Checklist',
    singular: 'Compliance item',
    description:
      'Project-wise statutory approvals, NOCs and registrations with authority, status, validity and evidence.',
    module: 'projects',
    scope: 'project',
    fields: {
      item: T('Requirement', { required: true, max: 240 }),
      category: SELECT(
        'Category',
        [
          'Land & title',
          'Planning & zoning',
          'Building permit',
          'Fire & life safety',
          'Environment',
          'Aviation & height',
          'Metro & rail',
          'Utilities',
          'Lifts & vertical transport',
          'Labour & establishment',
          'Quality & structural',
          'Occupancy & completion',
          'Real estate & sales',
          'Other',
        ],
        { default: 'Building permit', required: true },
      ),
      gate: SELECT('Stage gate', ['Pre-construction', 'Pre-occupancy', 'Operations'], {
        default: 'Pre-construction',
        required: true,
      }),
      authority: T('Authority / department', { max: 200 }),
      statute: T('Statutory basis', { max: 240 }),
      status: SELECT(
        'Status',
        ['not_started', 'in_progress', 'submitted', 'approved', 'rejected', 'not_applicable'],
        { default: 'not_started' },
      ),
      application_no: T('Application / file no.', { max: 120 }),
      owner_user_id: REF('Owner', 'users', 'users', 'full_name'),
      due_date: DATE('Target date'),
      submitted_on: DATE('Submitted on'),
      approved_on: DATE('Approved on'),
      valid_until: DATE('Valid until'),
      fee: MONEY('Fee paid (₹)', { min: 0, default: 0 }),
      evidence: T('Evidence / document reference', { max: 300 }),
      blocking: CHECK('Blocks the next stage'),
      notes: TA('Conditions / notes'),
    },
    listColumns: [
      'item',
      'category',
      'gate',
      'status',
      'authority',
      'due_date',
      'approved_on',
      'valid_until',
    ],
    searchFields: ['item', 'authority', 'statute', 'application_no', 'evidence', 'notes'],
    defaultSort: 'due_date',
    defaultDir: 'asc',
    hasUpdatedAt: true,
    statusField: 'status',
  },
];
