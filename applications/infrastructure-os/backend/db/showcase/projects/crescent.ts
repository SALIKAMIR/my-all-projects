import type { ShowcaseProject } from '../types.js';

/** Multi-speciality hospital — new showcase project. */
export const crescent: ShowcaseProject = {
  code: 'CMC-05',
  name: 'Crescent Medical Centre',
  projectType: 'building',
  status: 'active',
  priority: 'critical',
  description:
    'Six storey multi-speciality hospital with emergency department, outpatient clinics, inpatient wards, operating theatres, ICU, diagnostic imaging and medical gas infrastructure. Records describe construction progress only; no clinical or regulatory certification is claimed.',
  client: 'Crescent Healthcare Group',
  address: 'Al Barsha South, Plot 118',
  city: 'Dubai',
  start: -200,
  end: 280,
  contractValue: 214_000_000,
  approvedBudget: 198_000_000,
  phases: [
    { name: 'Substructure', start: -200, end: -110, progress: 100, status: 'completed' },
    { name: 'Superstructure', start: -120, end: 40, progress: 78, status: 'active' },
    { name: 'MEP & Medical Systems', start: 0, end: 170, progress: 26, status: 'active' },
    { name: 'Fitout & Commissioning', start: 140, end: 280, progress: 0, status: 'planned' },
  ],
  tasks: [
    { name: 'Site clearance and piling platform', phase: 0, start: -200, days: 30, progress: 100, status: 'completed' },
    { name: 'Bored piles and pile caps', phase: 0, start: -170, days: 55, progress: 100, status: 'completed' },
    { name: 'Ground slab and drainage bedding', phase: 0, start: -115, days: 30, progress: 100, status: 'completed' },
    { name: 'Columns and shear walls to level 03', phase: 1, start: -70, days: 70, progress: 86, status: 'in_progress', priority: 'high' },
    { name: 'Ward floor slabs and beam casings', phase: 1, start: -40, days: 70, progress: 58, status: 'in_progress' },
    { name: 'Theatre structural framing and vibration isolation', phase: 1, start: 5, days: 35, progress: 0, status: 'planned', priority: 'high' },
    { name: 'Medical gas distribution and manifolds', phase: 2, start: 0, days: 65, progress: 24, status: 'in_progress', assignee: 'site' },
    { name: 'HVAC air handling and pressure regime', phase: 2, start: 15, days: 80, progress: 18, status: 'in_progress' },
    { name: 'Electrical infrastructure and essential power', phase: 2, start: 30, days: 70, progress: 10, status: 'in_progress' },
    { name: 'Imaging room shielding installation', phase: 3, start: 140, days: 40, progress: 0, status: 'planned', priority: 'high' },
    { name: 'Ward and theatre fitout', phase: 3, start: 165, days: 75, progress: 0, status: 'planned' },
    { name: 'Integrated systems commissioning', phase: 3, start: 245, days: 35, progress: 0, status: 'planned', priority: 'critical' },
  ],
  milestones: [
    { name: 'Substructure complete', due: -105, amount: 26_000_000, status: 'completed' },
    { name: 'Structure topped out', due: 40, amount: 42_000_000, status: 'in_progress' },
    { name: 'Medical gas systems tested', due: 165, amount: 16_000_000, status: 'pending' },
    { name: 'Operational readiness handover', due: 275, amount: 30_000_000, status: 'pending' },
  ],
  risks: [
    {
      title: 'Medical equipment interface data outstanding',
      description: 'Vendor utility matrices for imaging and theatre equipment are incomplete, blocking final MEP coordination.',
      probability: 'high',
      impact: 'high',
      severity: 'critical',
      status: 'mitigating',
    },
    {
      title: 'Vibration criteria at theatre slabs',
      description: 'Structural framing may exceed the vibration limit specified for theatre equipment.',
      probability: 'medium',
      impact: 'high',
      severity: 'high',
      status: 'open',
    },
  ],
  issues: [
    { title: 'Medical gas riser shaft access conflict', description: 'Riser access doors clash with corridor finishes on level 02.', severity: 'high', status: 'open', due: 12 },
  ],
  buildings: [
    {
      name: 'Crescent Medical Building',
      description: 'Hospital block with emergency, outpatient, ward, theatre and plant levels.',
      kind: 'hospital',
      widthMm: 60_000,
      depthMm: 42_000,
      baysX: 4,
      baysY: 2,
      withColumns: true,
      withBeams: true,
      roomNames: ['Emergency Bays', 'Triage', 'Imaging Suite', 'Consultation', 'Treatment', 'Nurse Station', 'Patient Ward', 'Isolation Room'],
      floors: [
        { name: 'Ground Floor — Emergency', level: 0, elevationM: 0, heightM: 6.0, variation: 0, structural: true },
        { name: 'Level 01 — Outpatients', level: 1, elevationM: 6.0, heightM: 4.5, variation: 1 },
        { name: 'Level 02 — Wards', level: 2, elevationM: 10.5, heightM: 4.5, variation: 2, mep: true },
        { name: 'Level 03 — Wards', level: 3, elevationM: 15.0, heightM: 4.5, variation: 3 },
        { name: 'Level 04 — Theatres & ICU', level: 4, elevationM: 19.5, heightM: 5.0, variation: 4, structural: true },
        { name: 'Roof Plant', level: 5, elevationM: 24.5, heightM: 3.5, variation: 5 },
      ],
    },
  ],
  projectDrawings: [
    { number: 'C-000', title: 'Site Plan and Ambulance Access', discipline: 'civil', category: 'site-plan', scale: '1:500' },
  ],
  extraSheets: [
    { number: 'A-901', title: 'Section Through Ward Block', discipline: 'architectural', category: 'section', scale: '1:100' },
    { number: 'M-201', title: 'Medical Gas Riser Diagram', discipline: 'mep', category: 'services-layout', scale: '1:100' },
  ],
  boq: {
    title: 'Crescent Medical Centre — Measured Works',
    description: 'Structure, envelope, medical services and specialist fitout.',
    status: 'approved',
    items: [
      { no: '01-010', description: 'Bored piles 900 mm diameter', unit: 'm', qty: 3_850, rate: 620, category: 'Substructure', source: 'approved' },
      { no: '01-020', description: 'Pile caps and ground beams', unit: 'm3', qty: 2_420, rate: 715, category: 'Substructure', source: 'approved' },
      { no: '02-010', description: 'Reinforced concrete columns and walls', unit: 'm3', qty: 4_150, rate: 905, category: 'Superstructure', source: 'geometry' },
      { no: '02-020', description: 'Ward floor slabs 350 mm', unit: 'm2', qty: 24_600, rate: 445, category: 'Superstructure', source: 'geometry' },
      { no: '03-010', description: 'Aluminium curtain wall and glazing', unit: 'm2', qty: 9_800, rate: 1_180, category: 'Facade', source: 'manual' },
      { no: '04-010', description: 'Medical gas pipework and outlets', unit: 'no', qty: 1_240, rate: 2_450, category: 'Medical services', source: 'manual' },
      { no: '04-020', description: 'Theatre HVAC with HEPA filtration', unit: 'no', qty: 8, rate: 385_000, category: 'HVAC', source: 'manual' },
      { no: '05-010', description: 'Essential power generators and UPS', unit: 'no', qty: 4, rate: 1_450_000, category: 'Electrical', source: 'manual' },
      { no: '06-010', description: 'Radiation shielding to imaging rooms', unit: 'm2', qty: 460, rate: 3_250, category: 'Specialist', source: 'estimated' },
      { no: '07-010', description: 'Vinyl healthcare flooring', unit: 'm2', qty: 18_400, rate: 185, category: 'Fitout', source: 'estimated' },
      { no: '07-020', description: 'Fire compartmentation and doors', unit: 'no', qty: 420, rate: 4_200, category: 'Fire', source: 'manual' },
    ],
  },
  costCodes: [
    { code: '01-SS', name: 'Substructure', budget: 38_000_000 },
    { code: '02-SU', name: 'Superstructure', budget: 56_000_000 },
    { code: '03-MS', name: 'Medical Systems', budget: 62_000_000 },
    { code: '04-FI', name: 'Fitout & Commissioning', budget: 42_000_000 },
  ],
  materials: [
    { code: 'CMC-CON-40', name: 'Ready-mix concrete C40', category: 'Concrete', unit: 'm3', reorder: 90, cost: 298, stock: 145 },
    { code: 'CMC-STL-16', name: 'Reinforcement bar 16 mm', category: 'Steel', unit: 't', reorder: 30, cost: 2_680, stock: 64 },
    { code: 'CMC-MGS-O2', name: 'Medical oxygen outlet set', category: 'Medical gas', unit: 'no', reorder: 40, cost: 2_450, stock: 28 },
    { code: 'CMC-HEP-FLT', name: 'HEPA filter H14', category: 'HVAC', unit: 'no', reorder: 12, cost: 4_800, stock: 9 },
    { code: 'CMC-LEAD-BRD', name: 'Lead shielding board 3 mm', category: 'Specialist', unit: 'm2', reorder: 60, cost: 3_250, stock: 74 },
  ],
  suppliers: [
    { key: 'medical', name: 'MedSupply Gulf', category: 'Medical systems', email: 'orders@medsupply.example' },
    { key: 'hvac', name: 'Precision Air Systems', category: 'HVAC', email: 'supply@precisionair.example' },
  ],
  purchases: [
    {
      number: 'PO-CMC-0001',
      supplierKey: 'medical',
      status: 'received',
      expectedOffset: -6,
      received: true,
      items: [
        { materialCode: 'CMC-MGS-O2', description: 'Medical oxygen outlet set', unit: 'no', qty: 36, rate: 2_450 },
        { materialCode: 'CMC-HEP-FLT', description: 'HEPA filter H14', unit: 'no', qty: 8, rate: 4_800 },
      ],
    },
  ],
  expenses: [
    { description: 'Piling subcontract certificate 05', supplierKey: 'medical', amount: 3_640_000, costCode: '01-SS', offset: -52, status: 'approved' },
    { description: 'Ward slab concrete supply', supplierKey: 'hvac', amount: 1_980_000, costCode: '02-SU', offset: -20, status: 'approved' },
    { description: 'Medical gas manifold procurement', supplierKey: 'medical', amount: 1_260_000, costCode: '03-MS', offset: -8, status: 'submitted' },
  ],
  quality: {
    inspections: [
      { number: 'INS-CMC-001', title: 'Theatre slab vibration isolation check', location: 'Level 04 theatre block', offset: -6, status: 'completed', result: 'conditional' },
      { number: 'INS-CMC-002', title: 'Medical gas pipework pressure test', location: 'Level 02 riser', offset: -2, status: 'completed', result: 'pass' },
      { number: 'INS-CMC-003', title: 'Clean room envelope inspection', location: 'Level 04 theatre 2', offset: 9, status: 'scheduled', result: null },
    ],
    ncrs: [
      { number: 'NCR-CMC-001', title: 'Vibration isolation pad thickness below specification', description: 'Two isolation pads measured 40 mm against the specified 50 mm beneath theatre equipment bases.', severity: 'critical', status: 'action_required' },
    ],
  },
  safety: [
    { type: 'observation', offset: -2, description: 'Oxygen cylinder storage not segregated from general stores.', severity: 'high', action: 'Cylinders relocated to ventilated store with signage.', status: 'closed' },
    { type: 'training', offset: -7, description: 'Confined space entry training for riser and drainage works.', severity: 'low', action: 'Twenty-two operatives certified.', status: 'closed' },
    { type: 'audit', offset: -1, description: 'Monthly electrical safety audit of temporary distribution.', severity: 'medium', action: 'Two boards tagged out for repair.', status: 'open' },
  ],
  documents: [
    { title: 'Medical equipment utility matrix (partial)', category: 'technical', description: 'Vendor data for imaging and theatre equipment; several interfaces still outstanding.', status: 'in_review' },
    { title: 'Infection control method statement', category: 'method-statement', description: 'Construction-phase dust and access controls for clinical areas.', status: 'approved' },
    { title: 'Commissioning plan — medical systems', category: 'technical', description: 'Sequence for gas, HVAC pressure and essential power testing.', status: 'draft' },
  ],
  rfis: [
    { number: 'RFI-CMC-001', subject: 'Theatre slab vibration limit', question: 'Confirm the acceptable vibration velocity at theatre equipment bases after isolation.', status: 'responded', priority: 'high', offset: -10 },
    { number: 'RFI-CMC-002', subject: 'Imaging room shielding junction detail', question: 'Clarify shielding overlap at the door frame junction for room B.', status: 'open', priority: 'high', offset: 3 },
  ],
  approvals: [
    { title: 'Approve theatre vibration remediation', entityType: 'document', notes: 'Replacement isolation pads and re-test proposal attached.' },
    { title: 'Approve medical gas subcontract variation', entityType: 'variation_order', notes: 'Additional outlets in level 03 ward following clinical review.' },
  ],
  contracts: [
    { number: 'C-CMC-001', title: 'Main construction contract', type: 'main', counterparty: 'Crescent Healthcare Group', value: 214_000_000, status: 'active' },
    { number: 'SC-CMC-002', title: 'Medical gas systems subcontract', type: 'subcontract', counterparty: 'MedSupply Gulf', value: 18_400_000, status: 'active' },
  ],
  dprs: [
    { offset: -1, workforce: 268, completed: 'Ward slab reinforcement fixed on level 02 grid A–C; gas riser brackets installed.', delays: 'None.', weather: 'Clear', status: 'verified' },
    { offset: -2, workforce: 254, completed: 'Theatre structural framing erection commenced; shielding boards delivered.', delays: 'Delivery delayed 3 hours at gate.', weather: 'Hazy', status: 'verified' },
    { offset: -3, workforce: 241, completed: 'HVAC duct installation progressed on level 01; electrical containment first fix.', delays: 'Design query open on riser access.', weather: 'Clear', status: 'submitted' },
  ],
  equipment: [
    { code: 'EQ-CMC-TC1', name: 'Tower crane Potain MDT 389', type: 'crane', rate: 340, status: 'in_use' },
    { code: 'EQ-CMC-GEN', name: 'Generator 500 kVA (site power)', type: 'power', rate: 120, status: 'in_use' },
  ],
};
