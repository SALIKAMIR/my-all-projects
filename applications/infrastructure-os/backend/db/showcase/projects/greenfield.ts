import type { ShowcaseProject } from '../types.js';

/** Urban road and utility development — new showcase project. */
export const greenfield: ShowcaseProject = {
  code: 'GUI-07',
  name: 'Greenfield Urban Infrastructure',
  projectType: 'infrastructure',
  status: 'active',
  priority: 'high',
  description:
    'Urban infrastructure package comprising 3.4 km of primary and secondary roads, footpaths, storm drainage, potable water, sewerage, street lighting and landscaped utility corridors serving a new mixed-use district.',
  client: 'Greenfield Development Authority',
  address: 'Greenfield District, Sector 4 to Sector 9',
  city: 'Sharjah',
  start: -160,
  end: 230,
  contractValue: 74_000_000,
  approvedBudget: 68_500_000,
  phases: [
    { name: 'Earthwork & Utilities Corridor', start: -160, end: -70, progress: 100, status: 'completed' },
    { name: 'Drainage & Water Networks', start: -80, end: 60, progress: 68, status: 'active' },
    { name: 'Road Construction', start: -20, end: 130, progress: 34, status: 'active' },
    { name: 'Lighting, Landscaping & Handover', start: 100, end: 230, progress: 0, status: 'planned' },
  ],
  tasks: [
    { name: 'Topsoil strip and earthworks', phase: 0, start: -160, days: 45, progress: 100, status: 'completed' },
    { name: 'Service corridor excavation', phase: 0, start: -115, days: 45, progress: 100, status: 'completed' },
    { name: 'Storm drainage mains and manholes', phase: 1, start: -80, days: 60, progress: 74, status: 'in_progress', priority: 'high' },
    { name: 'Potable water transmission main', phase: 1, start: -60, days: 55, progress: 66, status: 'in_progress' },
    { name: 'Sewerage gravity network and lift station', phase: 1, start: -40, days: 70, progress: 48, status: 'in_progress', assignee: 'site' },
    { name: 'Sub-base and base course — Road 1', phase: 2, start: -20, days: 40, progress: 52, status: 'in_progress' },
    { name: 'Asphalt wearing course — Road 1', phase: 2, start: 20, days: 30, progress: 8, status: 'in_progress' },
    { name: 'Kerb, footpath and tactile paving', phase: 2, start: 40, days: 45, progress: 0, status: 'planned' },
    { name: 'Street lighting columns and cabling', phase: 3, start: 100, days: 40, progress: 0, status: 'planned' },
    { name: 'Landscape planting and irrigation', phase: 3, start: 120, days: 55, progress: 0, status: 'planned' },
    { name: 'Road marking and sign gantry installation', phase: 3, start: 175, days: 30, progress: 0, status: 'planned' },
  ],
  milestones: [
    { name: 'Utilities corridor complete', due: -68, amount: 12_000_000, status: 'completed' },
    { name: 'Drainage network commissioned', due: 60, amount: 14_500_000, status: 'in_progress' },
    { name: 'Road 1 open to traffic', due: 130, amount: 16_000_000, status: 'pending' },
    { name: 'District infrastructure handover', due: 225, amount: 11_000_000, status: 'pending' },
  ],
  risks: [
    {
      title: 'Utility clash at Sector 6 crossing',
      description: 'Existing 132 kV cable crosses the new storm main alignment; protection works are unresolved.',
      probability: 'high',
      impact: 'high',
      severity: 'critical',
      status: 'mitigating',
    },
    {
      title: 'Asphalt plant capacity during peak season',
      description: 'Regional plant capacity is committed to two other projects in the same window.',
      probability: 'medium',
      impact: 'medium',
      severity: 'medium',
      status: 'open',
    },
  ],
  issues: [
    { title: 'Temporary road diversion approvals', description: 'Traffic diversion plan awaiting authority sign-off for Sector 7.', severity: 'high', status: 'open', due: 9 },
  ],
  buildings: [
    {
      name: 'Greenfield Corridor',
      description: 'Road and utility corridor asset with surface works and buried services.',
      kind: 'infrastructure',
      widthMm: 200_000,
      depthMm: 24_000,
      baysX: 4,
      baysY: 1,
      floors: [
        { name: 'Surface Level', level: 0, elevationM: 0, heightM: 0.6, variation: 0, structural: true, noRooms: true },
        { name: 'Utility Corridor', level: -1, elevationM: -2.4, heightM: 2.4, variation: 1, noRooms: true },
      ],
    },
  ],
  projectDrawings: [
    { number: 'C-101', title: 'Road Alignment Plan — Sector 4 to 9', discipline: 'civil', category: 'alignment', scale: '1:1000' },
  ],
  extraSheets: [
    { number: 'C-201', title: 'Storm Drainage Long Section', discipline: 'civil', category: 'section', scale: '1:500' },
    { number: 'C-301', title: 'Typical Road Cross Section', discipline: 'civil', category: 'section', scale: '1:50' },
  ],
  boq: {
    title: 'Greenfield Urban Infrastructure — Measured Works',
    description: 'Roadworks, drainage, water, sewerage and street lighting.',
    status: 'approved',
    items: [
      { no: '01-010', description: 'Excavation and disposal for road formation', unit: 'm3', qty: 96_000, rate: 26, category: 'Earthwork', source: 'approved' },
      { no: '02-010', description: 'Drainage excavation in rock', unit: 'm3', qty: 14_800, rate: 58, category: 'Drainage', source: 'approved' },
      { no: '02-020', description: 'Storm water pipes 600–1200 mm', unit: 'm', qty: 5_600, rate: 420, category: 'Drainage', source: 'geometry' },
      { no: '02-030', description: 'Precast manholes', unit: 'no', qty: 168, rate: 6_800, category: 'Drainage', source: 'manual' },
      { no: '03-010', description: 'Potable water HDPE main 400 mm', unit: 'm', qty: 3_400, rate: 385, category: 'Water', source: 'geometry' },
      { no: '04-010', description: 'Sewerage gravity main 500 mm', unit: 'm', qty: 2_900, rate: 610, category: 'Sewerage', source: 'geometry' },
      { no: '05-010', description: 'Sub-base and base course', unit: 'm2', qty: 68_000, rate: 78, category: 'Roadworks', source: 'geometry' },
      { no: '05-020', description: 'Asphalt wearing course 50 mm', unit: 'm2', qty: 62_000, rate: 96, category: 'Roadworks', source: 'geometry' },
      { no: '05-030', description: 'Kerb and footpath paving', unit: 'm', qty: 7_200, rate: 185, category: 'Roadworks', source: 'manual' },
      { no: '06-010', description: 'Street lighting columns and LED luminaires', unit: 'no', qty: 186, rate: 9_400, category: 'Lighting', source: 'manual' },
      { no: '07-010', description: 'Landscape planting and irrigation', unit: 'm2', qty: 12_400, rate: 145, category: 'Landscape', source: 'estimated' },
      { no: '08-010', description: 'Road marking and signage', unit: 'm2', qty: 6_800, rate: 42, category: 'Roadworks', source: 'estimated' },
    ],
  },
  costCodes: [
    { code: '01-EW', name: 'Earthwork', budget: 9_500_000 },
    { code: '02-DR', name: 'Drainage & Water', budget: 24_000_000 },
    { code: '03-RW', name: 'Roadworks', budget: 22_000_000 },
    { code: '04-LG', name: 'Lighting & Landscape', budget: 13_000_000 },
  ],
  materials: [
    { code: 'GUI-PIP-600', name: 'Concrete storm pipe 600 mm', category: 'Drainage', unit: 'm', reorder: 400, cost: 420, stock: 620 },
    { code: 'GUI-PIP-400', name: 'HDPE water main 400 mm', category: 'Water', unit: 'm', reorder: 300, cost: 385, stock: 240 },
    { code: 'GUI-ASP-WC', name: 'Asphalt wearing course mix', category: 'Roadworks', unit: 't', reorder: 500, cost: 118, stock: 780 },
    { code: 'GUI-KRB-01', name: 'Precast kerb unit', category: 'Roadworks', unit: 'm', reorder: 1_000, cost: 185, stock: 1_450 },
    { code: 'GUI-LGT-LED', name: 'LED street luminaire 150 W', category: 'Lighting', unit: 'no', reorder: 30, cost: 2_400, stock: 26 },
  ],
  suppliers: [
    { key: 'pipes', name: 'Gulf Pipe Industries', category: 'Pipes & drainage', email: 'sales@gulfpipe.example' },
    { key: 'asphalt', name: 'Sharjah Asphalt Works', category: 'Asphalt', email: 'dispatch@shjasphalt.example' },
  ],
  purchases: [
    {
      number: 'PO-GUI-0001',
      supplierKey: 'pipes',
      status: 'received',
      expectedOffset: -5,
      received: true,
      items: [
        { materialCode: 'GUI-PIP-600', description: 'Concrete storm pipe 600 mm', unit: 'm', qty: 480, rate: 420 },
        { materialCode: 'GUI-PIP-400', description: 'HDPE water main 400 mm', unit: 'm', qty: 300, rate: 385 },
      ],
    },
  ],
  expenses: [
    { description: 'Earthworks subcontract certificate 04', supplierKey: 'pipes', amount: 2_240_000, costCode: '01-EW', offset: -50, status: 'approved' },
    { description: 'Storm pipe supply — Sector 5', supplierKey: 'pipes', amount: 1_480_000, costCode: '02-DR', offset: -18, status: 'approved' },
    { description: 'Asphalt plant reservation', supplierKey: 'asphalt', amount: 720_000, costCode: '03-RW', offset: -4, status: 'submitted' },
  ],
  quality: {
    inspections: [
      { number: 'INS-GUI-001', title: 'Storm main bedding and gradient check', location: 'Sector 5, chainage 1+200', offset: -8, status: 'completed', result: 'pass' },
      { number: 'INS-GUI-002', title: 'Water main pressure test', location: 'Sector 6 rising main', offset: -2, status: 'completed', result: 'conditional' },
      { number: 'INS-GUI-003', title: 'Sub-base compaction testing', location: 'Road 1 chainage 0+400', offset: 7, status: 'scheduled', result: null },
    ],
    ncrs: [
      { number: 'NCR-GUI-001', title: 'Water main joint failed pressure test', description: 'One joint on the Sector 6 rising main lost pressure during the 10 bar test.', severity: 'major', status: 'action_required' },
    ],
  },
  safety: [
    { type: 'observation', offset: -3, description: 'Open trench unprotected at Sector 5 crossing.', severity: 'critical', action: 'Trench backfilled and barriers installed immediately.', status: 'closed' },
    { type: 'toolbox_talk', offset: -6, description: 'Toolbox talk on trench shoring and excavation safety.', severity: 'low', action: 'Attendance recorded.', status: 'closed' },
    { type: 'inspection', offset: -1, description: 'Weekly traffic management inspection.', severity: 'medium', action: 'Two signs repositioned.', status: 'closed' },
  ],
  documents: [
    { title: 'Traffic management plan — Sector 7', category: 'method-statement', description: 'Diversion layout, signage and pedestrian management.', status: 'in_review' },
    { title: 'Utility corridor coordination drawing', category: 'technical', description: 'Combined services layout with clearances.', status: 'approved' },
    { title: 'Landscape and irrigation specification', category: 'specification', description: 'Planting schedule and irrigation zoning.', status: 'draft' },
  ],
  rfis: [
    { number: 'RFI-GUI-001', subject: 'Cable crossing protection at Sector 6', question: 'Confirm the concrete protection slab detail over the existing 132 kV cable.', status: 'responded', priority: 'high', offset: -9 },
    { number: 'RFI-GUI-002', subject: 'Footpath width at bus stop', question: 'Footpath narrows to 1.2 m at the proposed bus stop; confirm widening.', status: 'open', priority: 'medium', offset: 6 },
  ],
  approvals: [
    { title: 'Approve Sector 7 traffic diversion', entityType: 'document', notes: 'Diversion duration 8 weeks with two lane closures.' },
  ],
  contracts: [
    { number: 'C-GUI-001', title: 'District infrastructure contract', type: 'main', counterparty: 'Greenfield Development Authority', value: 74_000_000, status: 'active' },
    { number: 'SC-GUI-002', title: 'Roadworks subcontract', type: 'subcontract', counterparty: 'Sharjah Asphalt Works', value: 18_900_000, status: 'active' },
  ],
  dprs: [
    { offset: -1, workforce: 118, completed: 'Storm main laid 96 m in Sector 5; manholes cast at chainage 1+320.', delays: 'Rock encountered for 12 m.', weather: 'Clear', status: 'verified' },
    { offset: -2, workforce: 112, completed: 'Sub-base spread on Road 1; water main joint repair completed.', delays: 'None.', weather: 'Hazy', status: 'verified' },
    { offset: -3, workforce: 104, completed: 'Sewer manhole installation and kerb line setting out.', delays: 'Survey equipment calibration.', weather: 'Clear', status: 'submitted' },
  ],
  equipment: [
    { code: 'EQ-GUI-EX1', name: 'Excavator CAT 336', type: 'earthmoving', rate: 215, status: 'in_use' },
    { code: 'EQ-GUI-RL1', name: 'Road roller Bomag 12 t', type: 'compaction', rate: 145, status: 'in_use' },
  ],
};
