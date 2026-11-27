import type { ShowcaseProject } from '../types.js';

/**
 * Highway and interchange infrastructure (existing project, enriched).
 * The seeder only adds records that are not already present, keyed on the
 * natural identifiers below.
 */
export const rayyan: ShowcaseProject = {
  code: 'ARI-02',
  name: 'Al Rayyan Interchange',
  projectType: 'infrastructure',
  status: 'active',
  priority: 'critical',
  description:
    'Grade-separated highway interchange with four ramps, two bridge structures, retaining walls, drainage, pavement layers, street lighting and utility crossings on the Al Rayyan corridor.',
  client: 'Roads & Transport Authority',
  address: 'Al Rayyan Corridor, Chainage 4+200',
  city: 'Abu Dhabi',
  start: -300,
  end: 120,
  contractValue: 104_000_000,
  approvedBudget: 96_500_000,
  phases: [
    { name: 'Earthwork & Diversions', start: -300, end: -200, progress: 100, status: 'completed' },
    { name: 'Bridges & Structures', start: -210, end: -20, progress: 92, status: 'active' },
    { name: 'Pavement & Interchange Works', start: -120, end: 70, progress: 58, status: 'active' },
    { name: 'Lighting, Markings & Handover', start: 20, end: 120, progress: 0, status: 'planned' },
  ],
  tasks: [
    { name: 'Traffic diversion and site access', phase: 0, start: -300, days: 40, progress: 100, status: 'completed' },
    { name: 'Bulk earthworks and embankment', phase: 0, start: -260, days: 60, progress: 100, status: 'completed' },
    { name: 'Piling for bridge piers', phase: 1, start: -210, days: 55, progress: 100, status: 'completed' },
    { name: 'Pier construction — span 3 to 6', phase: 1, start: -60, days: 90, progress: 35, status: 'in_progress', priority: 'high' },
    { name: 'Bridge deck segment erection', phase: 1, start: 31, days: 60, progress: 0, status: 'planned', priority: 'critical' },
    { name: 'Retaining wall construction', phase: 2, start: -120, days: 70, progress: 68, status: 'in_progress' },
    { name: 'Sub-base and base course', phase: 2, start: -80, days: 60, progress: 54, status: 'in_progress' },
    { name: 'Asphalt binder and wearing course', phase: 2, start: -20, days: 55, progress: 22, status: 'in_progress' },
    { name: 'Drainage and culvert installation', phase: 2, start: -60, days: 65, progress: 46, status: 'in_progress', assignee: 'site' },
    { name: 'Street lighting and electrical ducts', phase: 3, start: 20, days: 45, progress: 0, status: 'planned' },
    { name: 'Road marking and signage', phase: 3, start: 60, days: 30, progress: 0, status: 'planned' },
    { name: 'Commissioning and authority handover', phase: 3, start: 95, days: 25, progress: 0, status: 'planned' },
  ],
  milestones: [
    { name: 'Bridge deck completion', due: 90, amount: 12_000_000, status: 'pending' },
    { name: 'Mainline pavement complete', due: 65, amount: 14_000_000, status: 'pending' },
    { name: 'Interchange open to traffic', due: 115, amount: 18_000_000, status: 'pending' },
  ],
  risks: [
    {
      title: 'Deck segment delivery window',
      description: 'Precast segments are cast off site and must match the erection sequence.',
      probability: 'medium',
      impact: 'high',
      severity: 'high',
      status: 'mitigating',
    },
    {
      title: 'Utility crossing at chainage 4+650',
      description: 'Existing fibre duct crosses the ramp embankment; relocation is pending.',
      probability: 'high',
      impact: 'medium',
      severity: 'high',
      status: 'open',
    },
  ],
  issues: [
    { title: 'Night work permit renewal', description: 'Permit for deck erection night shifts expires in four weeks.', severity: 'medium', status: 'in_progress', due: 24 },
  ],
  buildings: [
    {
      name: 'Interchange Structures',
      description: 'Bridge deck and ground-level structures for the grade-separated interchange.',
      kind: 'infrastructure',
      widthMm: 240_000,
      depthMm: 40_000,
      baysX: 4,
      baysY: 1,
      withColumns: true,
      floors: [
        { name: 'Ground Level', level: 0, elevationM: 0, heightM: 1.2, variation: 0, structural: true, noRooms: true },
        { name: 'Deck Level', level: 1, elevationM: 7.2, heightM: 1.6, variation: 1, noRooms: true },
      ],
    },
  ],
  projectDrawings: [
    { number: 'C-101', title: 'Interchange Alignment and Ramps', discipline: 'civil', category: 'alignment', scale: '1:1000' },
  ],
  extraSheets: [
    { number: 'C-201', title: 'Bridge Deck General Arrangement', discipline: 'structural', category: 'structural-layout', scale: '1:200' },
    { number: 'C-301', title: 'Drainage Layout and Long Section', discipline: 'civil', category: 'services-layout', scale: '1:500' },
    { number: 'C-401', title: 'Pavement Layers Cross Section', discipline: 'civil', category: 'section', scale: '1:50' },
  ],
  boq: {
    title: 'Al Rayyan Interchange — Roadworks & Structures',
    description: 'Earthwork, pavement, bridge structures and drainage measured works.',
    status: 'approved',
    items: [
      { no: '01-010', description: 'Bulk earthworks and embankment fill', unit: 'm3', qty: 182_000, rate: 28, category: 'Earthwork', source: 'approved' },
      { no: '02-010', description: 'Bored piles 1200 mm for piers', unit: 'm', qty: 2_640, rate: 980, category: 'Structures', source: 'approved' },
      { no: '02-020', description: 'Pier columns and caps C50', unit: 'm3', qty: 3_850, rate: 985, category: 'Structures', source: 'geometry' },
      { no: '02-030', description: 'Precast deck segments', unit: 'no', qty: 168, rate: 78_000, category: 'Structures', source: 'manual' },
      { no: '03-010', description: 'Sub-base and base course', unit: 'm2', qty: 148_000, rate: 72, category: 'Pavement', source: 'geometry' },
      { no: '03-020', description: 'Asphalt binder course 60 mm', unit: 'm2', qty: 142_000, rate: 58, category: 'Pavement', source: 'geometry' },
      { no: '03-030', description: 'Asphalt wearing course 40 mm', unit: 'm2', qty: 142_000, rate: 46, category: 'Pavement', source: 'geometry' },
      { no: '04-010', description: 'Retaining wall reinforced concrete', unit: 'm3', qty: 2_100, rate: 860, category: 'Structures', source: 'manual' },
      { no: '05-010', description: 'Storm drainage pipes and culverts', unit: 'm', qty: 4_200, rate: 465, category: 'Drainage', source: 'geometry' },
      { no: '06-010', description: 'Street lighting columns and luminaires', unit: 'no', qty: 142, rate: 11_800, category: 'Lighting', source: 'manual' },
      { no: '07-010', description: 'Road markings and signage', unit: 'm2', qty: 9_600, rate: 44, category: 'Finishes', source: 'estimated' },
    ],
  },
  costCodes: [
    { code: '01-EW', name: 'Earthwork', budget: 16_000_000 },
    { code: '02-BR', name: 'Bridges & Structures', budget: 38_000_000 },
    { code: '03-PV', name: 'Pavement', budget: 26_000_000 },
    { code: '04-DR', name: 'Drainage & Lighting', budget: 12_000_000 },
  ],
  materials: [
    { code: 'ARI-ASP-BC', name: 'Asphalt binder course mix', category: 'Pavement', unit: 't', reorder: 600, cost: 132, stock: 860 },
    { code: 'ARI-SEG-DK', name: 'Precast deck segment', category: 'Structures', unit: 'no', reorder: 8, cost: 78_000, stock: 6 },
    { code: 'ARI-PIP-900', name: 'Storm culvert pipe 900 mm', category: 'Drainage', unit: 'm', reorder: 200, cost: 465, stock: 260 },
    { code: 'ARI-CON-50', name: 'Ready-mix concrete C50', category: 'Concrete', unit: 'm3', reorder: 60, cost: 325, stock: 88 },
    { code: 'ARI-GEO-TEX', name: 'Geotextile separator', category: 'Geosynthetics', unit: 'm2', reorder: 2_000, cost: 12, stock: 3_400 },
  ],
  suppliers: [
    { key: 'precast', name: 'Emirates Precast', category: 'Precast concrete', email: 'orders@emiratesprecast.example' },
    { key: 'asphalt', name: 'Capital Asphalt', category: 'Asphalt', email: 'dispatch@capitalasphalt.example' },
  ],
  purchases: [
    {
      number: 'PO-ARI-0002',
      supplierKey: 'asphalt',
      status: 'partially_received',
      expectedOffset: 8,
      received: true,
      items: [
        { materialCode: 'ARI-ASP-BC', description: 'Asphalt binder course mix', unit: 't', qty: 620, rate: 132 },
        { materialCode: 'ARI-GEO-TEX', description: 'Geotextile separator', unit: 'm2', qty: 2_400, rate: 12 },
      ],
    },
  ],
  expenses: [
    { description: 'Piling subcontract certificate 06', supplierKey: 'precast', amount: 4_120_000, costCode: '02-BR', offset: -48, status: 'approved' },
    { description: 'Precast deck segment delivery', supplierKey: 'precast', amount: 3_560_000, costCode: '02-BR', offset: -30, status: 'approved' },
    { description: 'Asphalt plant supply — mainline', supplierKey: 'asphalt', amount: 1_840_000, costCode: '03-PV', offset: -9, status: 'submitted' },
  ],
  quality: {
    inspections: [
      { number: 'INS-ARI-001', title: 'Pier reinforcement inspection — span 4', location: 'Pier 4, chainage 4+380', offset: -10, status: 'completed', result: 'pass' },
      { number: 'INS-ARI-002', title: 'Pavement compaction testing', location: 'Mainline chainage 4+000', offset: -5, status: 'completed', result: 'pass' },
      { number: 'INS-ARI-003', title: 'Culvert jointing inspection', location: 'Ramp B, chainage 3+850', offset: 5, status: 'scheduled', result: null },
    ],
    ncrs: [
      { number: 'NCR-ARI-001', title: 'Compaction density below specification', description: 'One base course lot measured 94% against the 98% requirement.', severity: 'major', status: 'verification' },
    ],
  },
  safety: [
    { type: 'observation', offset: -4, description: 'Excavator working within the crane slew radius.', severity: 'high', action: 'Exclusion zone marked and banksman briefed.', status: 'closed' },
    { type: 'toolbox_talk', offset: -9, description: 'Toolbox talk on night-time working and lighting.', severity: 'low', action: 'Attendance recorded.', status: 'closed' },
    { type: 'inspection', offset: -2, description: 'Fall protection inspection on deck formwork.', severity: 'medium', action: 'Two anchor points re-certified.', status: 'closed' },
  ],
  documents: [
    { title: 'Bridge erection method statement', category: 'method-statement', description: 'Segment lifting, temporary bearings and stability checks.', status: 'approved' },
    { title: 'Traffic management plan — phase 3', category: 'method-statement', description: 'Diversion layout for deck erection over the carriageway.', status: 'approved' },
    { title: 'Pavement mix design', category: 'technical', description: 'Binder and wearing course mix design and test results.', status: 'in_review' },
  ],
  rfis: [
    { number: 'RFI-ARI-001', subject: 'Fibre duct relocation at chainage 4+650', question: 'Confirm the relocation route and protection for the existing fibre duct.', status: 'open', priority: 'high', offset: 2 },
    { number: 'RFI-ARI-002', subject: 'Temporary bearing shim thickness', question: 'Confirm shim stack allowance at pier 5 during segment erection.', status: 'responded', priority: 'medium', offset: -6 },
  ],
  approvals: [
    { title: 'Approve deck segment erection sequence', entityType: 'document', notes: 'Sequence and temporary works checked by the independent verifier.' },
  ],
  contracts: [
    { number: 'C-ARI-001', title: 'Interchange construction contract', type: 'main', counterparty: 'Roads & Transport Authority', value: 104_000_000, status: 'active' },
    { number: 'SC-ARI-002', title: 'Precast supply and erection', type: 'subcontract', counterparty: 'Emirates Precast', value: 24_500_000, status: 'active' },
  ],
  dprs: [
    { offset: -1, workforce: 176, completed: 'Pier 4 reinforcement fixed; deck segment trial fit completed.', delays: 'None.', weather: 'Clear', status: 'verified' },
    { offset: -2, workforce: 168, completed: 'Binder course laid 620 m on mainline eastbound.', delays: 'Plant breakdown 2 hours.', weather: 'Hot', status: 'verified' },
    { offset: -3, workforce: 158, completed: 'Culvert jointing progressed on ramp B; retaining wall formwork struck.', delays: 'Material delivery late.', weather: 'Clear', status: 'submitted' },
  ],
  equipment: [
    { code: 'EQ-ARI-LC1', name: 'Crawler crane 300 t', type: 'crane', rate: 560, status: 'in_use' },
    { code: 'EQ-ARI-PAV1', name: 'Paver Vögele Super 1900', type: 'paving', rate: 320, status: 'in_use' },
  ],
};
