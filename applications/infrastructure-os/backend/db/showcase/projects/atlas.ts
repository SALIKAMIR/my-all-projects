import type { ShowcaseProject } from '../types.js';

/** Industrial warehouse and logistics facility — new showcase project. */
export const atlas: ShowcaseProject = {
  code: 'ALP-06',
  name: 'Atlas Logistics Park',
  projectType: 'industrial',
  status: 'active',
  priority: 'high',
  description:
    'Large-format distribution warehouse with 24 loading docks, high-bay racking zones, industrial flooring, an attached two storey office block and external circulation for heavy goods vehicles.',
  client: 'Atlas Logistics Holdings',
  address: 'Dubai South, Logistics District Phase 2',
  city: 'Dubai',
  start: -150,
  end: 210,
  contractValue: 88_500_000,
  approvedBudget: 81_000_000,
  phases: [
    { name: 'Earthwork & Ground Improvement', start: -150, end: -90, progress: 100, status: 'completed' },
    { name: 'Structure & Envelope', start: -95, end: 45, progress: 64, status: 'active' },
    { name: 'Floors & Services', start: 10, end: 140, progress: 18, status: 'active' },
    { name: 'External Works & Handover', start: 110, end: 210, progress: 0, status: 'planned' },
  ],
  tasks: [
    { name: 'Site levelling and compaction', phase: 0, start: -150, days: 30, progress: 100, status: 'completed' },
    { name: 'Ground improvement and test loading', phase: 0, start: -120, days: 28, progress: 100, status: 'completed' },
    { name: 'Pad foundations and anchor bolts', phase: 1, start: -92, days: 40, progress: 100, status: 'completed' },
    { name: 'Structural steel portal frames', phase: 1, start: -52, days: 55, progress: 78, status: 'in_progress', priority: 'high' },
    { name: 'Roof and wall cladding', phase: 1, start: -10, days: 45, progress: 42, status: 'in_progress' },
    { name: 'Office block structure', phase: 1, start: -25, days: 40, progress: 55, status: 'in_progress' },
    { name: 'Industrial floor slab — warehouse', phase: 2, start: 10, days: 40, progress: 20, status: 'in_progress', assignee: 'site' },
    { name: 'Dock levellers and roller shutters', phase: 2, start: 30, days: 35, progress: 5, status: 'in_progress' },
    { name: 'Fire protection and sprinkler grid', phase: 2, start: 40, days: 45, progress: 0, status: 'planned' },
    { name: 'External pavements and drainage', phase: 3, start: 110, days: 45, progress: 0, status: 'planned' },
    { name: 'Racking interface survey and handover', phase: 3, start: 175, days: 30, progress: 0, status: 'planned', priority: 'high' },
  ],
  milestones: [
    { name: 'Ground improvement complete', due: -88, amount: 9_000_000, status: 'completed' },
    { name: 'Steel frame complete', due: 8, amount: 18_000_000, status: 'in_progress' },
    { name: 'Building watertight', due: 55, amount: 12_500_000, status: 'pending' },
    { name: 'Practical completion', due: 205, amount: 14_000_000, status: 'pending' },
  ],
  risks: [
    {
      title: 'Steel erection sequence and crane availability',
      description: 'A single 120 t crawler crane serves two erection fronts; breakdown stops both.',
      probability: 'medium',
      impact: 'high',
      severity: 'high',
      status: 'mitigating',
    },
    {
      title: 'Industrial floor flatness tolerance',
      description: 'Racking loads require very flat floors; poor pour control triggers costly grinding.',
      probability: 'medium',
      impact: 'medium',
      severity: 'medium',
      status: 'open',
    },
  ],
  issues: [
    { title: 'Dock pit dewatering during slab pours', description: 'Groundwater ingress is slowing dock pit construction.', severity: 'medium', status: 'in_progress', due: 15 },
  ],
  buildings: [
    {
      name: 'Distribution Warehouse',
      description: 'High-bay warehouse with loading docks, racking zones and dispatch area.',
      kind: 'warehouse',
      widthMm: 120_000,
      depthMm: 70_000,
      baysX: 5,
      baysY: 2,
      withColumns: true,
      roomNames: ['Storage Zone A', 'Storage Zone B', 'Racking Aisle 01', 'Racking Aisle 02', 'Dispatch', 'Loading Dock', 'Goods In', 'Amenity'],
      floors: [{ name: 'Warehouse Floor', level: 0, elevationM: 0, heightM: 12.0, variation: 0, structural: true }],
    },
    {
      name: 'Logistics Office Block',
      description: 'Two storey administration and operations office attached to the warehouse.',
      kind: 'office',
      widthMm: 30_000,
      depthMm: 20_000,
      baysX: 2,
      baysY: 2,
      floors: [
        { name: 'Ground Floor', level: 0, elevationM: 0, heightM: 4.2, variation: 1 },
        { name: 'Level 01', level: 1, elevationM: 4.2, heightM: 3.8, variation: 2, mep: true },
      ],
    },
  ],
  projectDrawings: [
    { number: 'C-000', title: 'Site Layout and Vehicle Circulation', discipline: 'civil', category: 'site-plan', scale: '1:1000' },
  ],
  extraSheets: [
    { number: 'S-301', title: 'Portal Frame Elevation Type A', discipline: 'structural', category: 'elevation', scale: '1:100' },
    { number: 'A-401', title: 'Loading Dock Section', discipline: 'architectural', category: 'section', scale: '1:50' },
  ],
  boq: {
    title: 'Atlas Logistics Park — Measured Works',
    description: 'Earthwork, steel structure, industrial flooring and external works.',
    status: 'approved',
    items: [
      { no: '01-010', description: 'Cut and fill to formation level', unit: 'm3', qty: 64_000, rate: 24, category: 'Earthwork', source: 'approved' },
      { no: '01-020', description: 'Ground improvement stone columns', unit: 'm', qty: 12_400, rate: 96, category: 'Earthwork', source: 'approved' },
      { no: '02-010', description: 'Pad foundations reinforced concrete', unit: 'm3', qty: 1_850, rate: 690, category: 'Substructure', source: 'geometry' },
      { no: '03-010', description: 'Structural steel portal frames', unit: 't', qty: 2_450, rate: 5_200, category: 'Structure', source: 'geometry' },
      { no: '03-020', description: 'Metal roof and wall cladding', unit: 'm2', qty: 26_800, rate: 285, category: 'Envelope', source: 'manual' },
      { no: '04-010', description: 'Industrial floor slab 200 mm, flatness FM2', unit: 'm2', qty: 8_400, rate: 195, category: 'Flooring', source: 'geometry' },
      { no: '04-020', description: 'Dock levellers and roller shutter doors', unit: 'no', qty: 24, rate: 68_000, category: 'Dock equipment', source: 'manual' },
      { no: '05-010', description: 'ESFR sprinkler installation', unit: 'm2', qty: 8_400, rate: 145, category: 'Fire', source: 'estimated' },
      { no: '06-010', description: 'External concrete pavement', unit: 'm2', qty: 14_200, rate: 165, category: 'External works', source: 'manual' },
      { no: '06-020', description: 'Site drainage and attenuation', unit: 'm', qty: 2_100, rate: 320, category: 'External works', source: 'estimated' },
    ],
  },
  costCodes: [
    { code: '01-EW', name: 'Earthwork & Ground Improvement', budget: 12_000_000 },
    { code: '02-ST', name: 'Structure & Envelope', budget: 34_000_000 },
    { code: '03-FL', name: 'Floors & Services', budget: 21_000_000 },
    { code: '04-EX', name: 'External Works', budget: 14_000_000 },
  ],
  materials: [
    { code: 'ALP-STL-PF', name: 'Portal frame steel section', category: 'Structural steel', unit: 't', reorder: 40, cost: 5_200, stock: 96 },
    { code: 'ALP-CLD-PNL', name: 'Insulated cladding panel', category: 'Envelope', unit: 'm2', reorder: 800, cost: 285, stock: 1_240 },
    { code: 'ALP-CON-SL', name: 'Ready-mix concrete C35', category: 'Concrete', unit: 'm3', reorder: 80, cost: 272, stock: 64 },
    { code: 'ALP-SPR-ESF', name: 'ESFR sprinkler head', category: 'Fire', unit: 'no', reorder: 150, cost: 78, stock: 210 },
    { code: 'ALP-DCK-LVL', name: 'Dock leveller unit', category: 'Dock equipment', unit: 'no', reorder: 4, cost: 68_000, stock: 3 },
  ],
  suppliers: [
    { key: 'steel', name: 'Atlas Steel Fabrication', category: 'Structural steel', email: 'orders@atlassteel.example' },
    { key: 'docks', name: 'DockPro Equipment', category: 'Dock equipment', email: 'sales@dockpro.example' },
  ],
  purchases: [
    {
      number: 'PO-ALP-0001',
      supplierKey: 'steel',
      status: 'sent',
      expectedOffset: 9,
      items: [
        { materialCode: 'ALP-STL-PF', description: 'Portal frame steel section', unit: 't', qty: 180, rate: 5_200 },
        { materialCode: 'ALP-CLD-PNL', description: 'Insulated cladding panel', unit: 'm2', qty: 640, rate: 285 },
      ],
    },
  ],
  expenses: [
    { description: 'Ground improvement subcontract certificate 02', supplierKey: 'steel', amount: 2_460_000, costCode: '01-EW', offset: -40, status: 'approved' },
    { description: 'Structural steel first delivery', supplierKey: 'steel', amount: 3_950_000, costCode: '02-ST', offset: -22, status: 'approved' },
    { description: 'Dock leveller advance payment', supplierKey: 'docks', amount: 540_000, costCode: '03-FL', offset: -6, status: 'submitted' },
  ],
  quality: {
    inspections: [
      { number: 'INS-ALP-001', title: 'Anchor bolt setting-out verification', location: 'Warehouse grid 1–12', offset: -30, status: 'completed', result: 'pass' },
      { number: 'INS-ALP-002', title: 'Steel frame bolt torque inspection', location: 'Warehouse bay 4', offset: -3, status: 'completed', result: 'conditional' },
      { number: 'INS-ALP-003', title: 'Floor flatness survey', location: 'Warehouse slab zone A', offset: 12, status: 'scheduled', result: null },
    ],
    ncrs: [
      { number: 'NCR-ALP-001', title: 'Bolt torque below specification in bay 4', description: 'Twelve holding-down bolts measured below the specified torque after frame alignment.', severity: 'major', status: 'verification' },
    ],
  },
  safety: [
    { type: 'observation', offset: -4, description: 'Unsecured cladding sheets stacked in the crane slew zone.', severity: 'high', action: 'Sheets relocated and area barricaded.', status: 'closed' },
    { type: 'toolbox_talk', offset: -8, description: 'Toolbox talk on steel erection and fall arrest.', severity: 'low', action: 'Attendance recorded.', status: 'closed' },
    { type: 'inspection', offset: -1, description: 'Weekly lifting gear inspection.', severity: 'medium', action: 'Two slings withdrawn from service.', status: 'closed' },
  ],
  documents: [
    { title: 'Steel erection method statement', category: 'method-statement', description: 'Erection sequence, crane positions and stability bracing.', status: 'approved' },
    { title: 'Industrial floor specification', category: 'specification', description: 'Flatness, abrasion resistance and joint layout requirements.', status: 'approved' },
    { title: 'Fire strategy summary', category: 'technical', description: 'Sprinkler design basis and smoke ventilation approach.', status: 'in_review' },
  ],
  rfis: [
    { number: 'RFI-ALP-001', subject: 'Dock pit reinforcement detail', question: 'Confirm additional trimmer bars at the dock pit corners.', status: 'responded', priority: 'medium', offset: -12 },
    { number: 'RFI-ALP-002', subject: 'Cladding interface at office link', question: 'Clarify the movement joint between warehouse cladding and office block.', status: 'open', priority: 'medium', offset: 5 },
  ],
  approvals: [
    { title: 'Approve dock equipment procurement', entityType: 'purchase_order', notes: 'Twenty-four levellers with roller shutters, delivery phased with slab completion.' },
  ],
  contracts: [
    { number: 'C-ALP-001', title: 'Main construction contract', type: 'main', counterparty: 'Atlas Logistics Holdings', value: 88_500_000, status: 'active' },
    { number: 'SC-ALP-002', title: 'Structural steel supply and erection', type: 'subcontract', counterparty: 'Atlas Steel Fabrication', value: 21_600_000, status: 'active' },
  ],
  dprs: [
    { offset: -1, workforce: 132, completed: 'Portal frames erected on grid 8–10; purlins fixed on bays 2 and 3.', delays: 'Wind hold for 2 hours in the afternoon.', weather: 'Windy', status: 'verified' },
    { offset: -2, workforce: 128, completed: 'Roof cladding panels installed on bay 1; slab sub-base trimmed.', delays: 'None.', weather: 'Clear', status: 'verified' },
    { offset: -3, workforce: 121, completed: 'Dock pit formwork stripped; anchor bolts re-torqued in bay 4.', delays: 'Concrete truck late by 1 hour.', weather: 'Hazy', status: 'submitted' },
  ],
  equipment: [
    { code: 'EQ-ALP-CR1', name: 'Crawler crane 120 t', type: 'crane', rate: 420, status: 'in_use' },
    { code: 'EQ-ALP-MEW', name: 'MEWP 26 m articulated', type: 'access', rate: 95, status: 'in_use' },
  ],
};
