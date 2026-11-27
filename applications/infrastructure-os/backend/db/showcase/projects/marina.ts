import type { ShowcaseProject } from '../types.js';

/**
 * Residential high-rise development (existing project, enriched).
 * Tower A level 01 and drawing A-101 already exist; the seeder skips records
 * that are already present and adds the missing floors, towers and sheets.
 */
export const marina: ShowcaseProject = {
  code: 'MBR-01',
  name: 'Marina Bay Residences',
  projectType: 'building',
  status: 'active',
  priority: 'high',
  description:
    'Multi-tower waterfront residential development with basement parking, podium amenities, 148 apartments, landscape deck and internal roads.',
  client: 'Marina Bay Holdings',
  address: 'Plot 14, Marina District',
  city: 'Dubai',
  start: -180,
  end: 240,
  contractValue: 52_400_000,
  approvedBudget: 48_000_000,
  phases: [
    { name: 'Enabling & Substructure', start: -180, end: -80, progress: 100, status: 'completed' },
    { name: 'Superstructure', start: -80, end: 85, progress: 62, status: 'active' },
    { name: 'Envelope & MEP', start: 40, end: 175, progress: 14, status: 'active' },
    { name: 'Fitout & Handover', start: 150, end: 240, progress: 0, status: 'planned' },
  ],
  tasks: [
    { name: 'Tower B piling and pile caps', phase: 0, start: -120, days: 45, progress: 100, status: 'completed' },
    { name: 'Podium slab and basement walls', phase: 0, start: -95, days: 40, progress: 100, status: 'completed' },
    { name: 'Tower A levels 02–04 structure', phase: 1, start: -55, days: 55, progress: 74, status: 'in_progress', priority: 'high' },
    { name: 'Tower B levels 01–03 structure', phase: 1, start: -30, days: 70, progress: 46, status: 'in_progress' },
    { name: 'Apartment blockwork and plaster', phase: 2, start: 40, days: 65, progress: 6, status: 'in_progress', assignee: 'site' },
    { name: 'Facade and balcony railings', phase: 2, start: 55, days: 70, progress: 0, status: 'planned' },
    { name: 'MEP risers and apartment first fix', phase: 2, start: 65, days: 75, progress: 0, status: 'planned' },
    { name: 'Apartment fitout and joinery', phase: 3, start: 150, days: 60, progress: 0, status: 'planned' },
    { name: 'Landscape deck and internal roads', phase: 3, start: 140, days: 55, progress: 0, status: 'planned' },
    { name: 'Snagging and handover', phase: 3, start: 220, days: 20, progress: 0, status: 'planned' },
  ],
  milestones: [
    { name: 'Tower A topped out', due: 40, amount: 8_000_000, status: 'in_progress' },
    { name: 'Tower B topped out', due: 75, amount: 7_500_000, status: 'pending' },
    { name: 'Podium amenities complete', due: 195, amount: 5_200_000, status: 'pending' },
  ],
  risks: [
    {
      title: 'Apartment mix change by client',
      description: 'Late unit mix revisions would affect blockwork and MEP layouts already released.',
      probability: 'medium',
      impact: 'high',
      severity: 'high',
      status: 'mitigating',
    },
    {
      title: 'Podium waterproofing sequencing',
      description: 'Landscape works cannot start until podium waterproofing is signed off.',
      probability: 'low',
      impact: 'medium',
      severity: 'medium',
      status: 'open',
    },
  ],
  issues: [
    { title: 'Tower B crane base design confirmation', description: 'Foundation design for the second tower crane awaiting consultant sign-off.', severity: 'medium', status: 'in_progress', due: 20 },
  ],
  buildings: [
    {
      name: 'Tower A',
      description: 'Residential tower with ground floor amenities and typical apartment floors.',
      kind: 'apartment',
      widthMm: 18_000,
      depthMm: 14_000,
      baysX: 2,
      baysY: 2,
      floors: [
        { name: 'Level 02', level: 2, elevationM: 6.8, heightM: 3.2, variation: 1 },
        { name: 'Level 03', level: 3, elevationM: 10.0, heightM: 3.2, variation: 2, structural: true },
        { name: 'Level 04', level: 4, elevationM: 13.2, heightM: 3.2, variation: 3 },
      ],
    },
    {
      name: 'Tower B',
      description: 'Second residential tower over the shared podium.',
      kind: 'apartment',
      widthMm: 16_000,
      depthMm: 13_000,
      baysX: 2,
      baysY: 2,
      floors: [
        { name: 'Ground Floor', level: 0, elevationM: 0, heightM: 4.0, variation: 0 },
        { name: 'Level 01', level: 1, elevationM: 4.0, heightM: 3.2, variation: 1, structural: true },
        { name: 'Level 02', level: 2, elevationM: 7.2, heightM: 3.2, variation: 2 },
      ],
    },
  ],
  projectDrawings: [
    { number: 'A-000', title: 'Site Plan and Podium Layout', discipline: 'architectural', category: 'site-plan', scale: '1:500' },
  ],
  extraSheets: [
    { number: 'A-902', title: 'Tower A South Elevation', discipline: 'architectural', category: 'elevation', scale: '1:200' },
    { number: 'A-903', title: 'Tower A Section B-B', discipline: 'architectural', category: 'section', scale: '1:100' },
  ],
  boq: {
    title: 'Marina Bay Residences — Fitout & External Works',
    description: 'Apartment finishes, facade, landscape and external works.',
    status: 'submitted',
    items: [
      { no: '101', description: 'Apartment blockwork 200 mm', unit: 'm2', qty: 18_600, rate: 78, category: 'Masonry', source: 'geometry' },
      { no: '102', description: 'Internal plaster and paint', unit: 'm2', qty: 46_800, rate: 42, category: 'Finishes', source: 'estimated' },
      { no: '103', description: 'Porcelain floor tiling', unit: 'm2', qty: 12_400, rate: 96, category: 'Finishes', source: 'manual' },
      { no: '104', description: 'Aluminium windows and balcony doors', unit: 'no', qty: 312, rate: 4_850, category: 'Facade', source: 'manual' },
      { no: '105', description: 'Balcony glass balustrade', unit: 'm', qty: 1_840, rate: 620, category: 'Facade', source: 'manual' },
      { no: '106', description: 'Kitchen joinery and appliances', unit: 'no', qty: 148, rate: 24_500, category: 'Fitout', source: 'manual' },
      { no: '107', description: 'Podium waterproofing', unit: 'm2', qty: 4_200, rate: 118, category: 'Waterproofing', source: 'geometry' },
      { no: '108', description: 'Landscape and irrigation', unit: 'm2', qty: 3_600, rate: 165, category: 'Landscape', source: 'estimated' },
      { no: '109', description: 'Internal roads and parking markings', unit: 'm2', qty: 5_400, rate: 148, category: 'External works', source: 'manual' },
      { no: '110', description: 'Passenger lifts supply and install', unit: 'no', qty: 6, rate: 385_000, category: 'Vertical transport', source: 'manual' },
    ],
  },
  costCodes: [
    { code: '05-FI', name: 'Fitout', budget: 14_500_000 },
    { code: '06-FA', name: 'Facade & Balustrade', budget: 9_800_000 },
    { code: '07-LS', name: 'Landscape & External', budget: 5_200_000 },
  ],
  materials: [
    { code: 'MBR-BLK-200', name: 'Concrete block 200 mm', category: 'Masonry', unit: 'no', reorder: 4_000, cost: 4.2, stock: 5_600 },
    { code: 'MBR-TIL-600', name: 'Porcelain tile 600 × 600', category: 'Finishes', unit: 'm2', reorder: 800, cost: 96, stock: 640 },
    { code: 'MBR-ALU-WIN', name: 'Aluminium window unit', category: 'Facade', unit: 'no', reorder: 20, cost: 4_850, stock: 14 },
    { code: 'MBR-WPF-MEM', name: 'Podium waterproofing membrane', category: 'Waterproofing', unit: 'm2', reorder: 500, cost: 118, stock: 720 },
  ],
  suppliers: [
    { key: 'joinery', name: 'Marina Joinery Works', category: 'Joinery', email: 'orders@marinajoinery.example' },
    { key: 'facade', name: 'Coastal Aluminium', category: 'Facade', email: 'supply@coastalalu.example' },
  ],
  purchases: [
    {
      number: 'PO-MBR-0002',
      supplierKey: 'facade',
      status: 'sent',
      expectedOffset: 14,
      items: [
        { materialCode: 'MBR-ALU-WIN', description: 'Aluminium window unit', unit: 'no', qty: 24, rate: 4_850 },
        { materialCode: 'MBR-BLK-200', description: 'Concrete block 200 mm', unit: 'no', qty: 6_000, rate: 4.2 },
      ],
    },
  ],
  expenses: [
    { description: 'Blockwork subcontract certificate 01', supplierKey: 'joinery', amount: 1_120_000, costCode: '05-FI', offset: -26, status: 'approved' },
    { description: 'Aluminium window sample and testing', supplierKey: 'facade', amount: 285_000, costCode: '06-FA', offset: -12, status: 'approved' },
    { description: 'Podium waterproofing procurement', supplierKey: 'joinery', amount: 340_000, costCode: '07-LS', offset: -5, status: 'submitted' },
  ],
  quality: {
    inspections: [
      { number: 'INS-MBR-002', title: 'Tower A level 03 slab reinforcement', location: 'Tower A, level 03', offset: -7, status: 'completed', result: 'pass' },
      { number: 'INS-MBR-003', title: 'Podium waterproofing membrane', location: 'Podium deck zone 2', offset: 8, status: 'scheduled', result: null },
    ],
    ncrs: [
      { number: 'NCR-MBR-002', title: 'Blockwork alignment tolerance', description: 'Partition wall in apartment 203 deviates 15 mm over 4 m.', severity: 'minor', status: 'open' },
    ],
  },
  safety: [
    { type: 'observation', offset: -3, description: 'Material stacking blocking the tower B access route.', severity: 'medium', action: 'Materials relocated to the laydown area.', status: 'closed' },
    { type: 'toolbox_talk', offset: -7, description: 'Toolbox talk on balcony edge protection.', severity: 'low', action: 'Attendance recorded.', status: 'closed' },
  ],
  documents: [
    { title: 'Apartment typical layout schedule', category: 'technical', description: 'Unit types, areas and finishes schedule.', status: 'approved', visibility: 'client' },
    { title: 'Podium landscape design intent', category: 'technical', description: 'Planting and amenity deck design intent.', status: 'in_review' },
  ],
  rfis: [
    { number: 'RFI-MBR-003', subject: 'Balcony drain outlet position', question: 'Confirm outlet position relative to the balustrade fixing zone.', status: 'open', priority: 'medium', offset: 5 },
  ],
  approvals: [
    { title: 'Approve apartment finishes schedule', entityType: 'document', notes: 'Client selection for tiles, joinery and sanitaryware.' },
  ],
  contracts: [
    { number: 'SC-MBR-004', title: 'Apartment fitout subcontract', type: 'subcontract', counterparty: 'Marina Joinery Works', value: 8_900_000, status: 'active' },
  ],
  dprs: [
    { offset: -1, workforce: 164, completed: 'Tower A level 03 slab poured; Tower B level 02 formwork erected.', delays: 'None.', weather: 'Clear', status: 'verified' },
    { offset: -2, workforce: 158, completed: 'Blockwork started in Tower A level 02 apartments.', delays: 'Block delivery delayed 2 hours.', weather: 'Hazy', status: 'verified' },
    { offset: -3, workforce: 149, completed: 'MEP sleeves set out on Tower B level 01.', delays: 'None.', weather: 'Clear', status: 'submitted' },
  ],
  equipment: [
    { code: 'EQ-MBR-TC2', name: 'Tower crane Potain MDT 219', type: 'crane', rate: 265, status: 'in_use' },
    { code: 'EQ-MBR-HOIST', name: 'Material hoist 2 t', type: 'hoist', rate: 85, status: 'in_use' },
  ],
};
