import type { PlanKind } from './plan.js';

/** Declarative shape of a showcase project. Pure data — no database access. */
export interface FloorSpec {
  name: string;
  level: number;
  elevationM: number;
  heightM: number;
  /** Rotates the room-name mix so floors are not identical. */
  variation?: number;
  /** Adds a structural layout sheet for this floor. */
  structural?: boolean;
  /** Adds a services layout sheet for this floor. */
  mep?: boolean;
  /** Skip room records (infrastructure assets). */
  noRooms?: boolean;
}

export interface BuildingSpec {
  name: string;
  description: string;
  kind: PlanKind;
  widthMm: number;
  depthMm: number;
  baysX: number;
  baysY: number;
  roomNames?: string[];
  withColumns?: boolean;
  withBeams?: boolean;
  floors: FloorSpec[];
}

export interface BoqItemSpec {
  no: string;
  description: string;
  unit: string;
  qty: number;
  rate: number;
  category: string;
  /** Manual/estimated/approved quantities are distinguished from geometry-derived ones. */
  source?: 'geometry' | 'manual' | 'estimated' | 'approved';
}

export interface TaskSpec {
  name: string;
  phase: number;
  start: number;
  days: number;
  progress: number;
  status: 'planned' | 'in_progress' | 'blocked' | 'completed';
  priority?: 'low' | 'medium' | 'high' | 'critical';
  assignee?: 'pm' | 'site' | 'qs';
}

export interface PhaseSpec {
  name: string;
  start: number;
  end: number;
  progress: number;
  status: 'planned' | 'active' | 'completed' | 'on_hold';
}

export interface MaterialSpec {
  code: string;
  name: string;
  category: string;
  unit: string;
  reorder: number;
  cost: number;
  /** Opening stock held at the project warehouse. */
  stock?: number;
}

export interface SupplierSpec {
  key: string;
  name: string;
  category: string;
  email: string;
}

export interface PurchaseSpec {
  number: string;
  supplierKey: string;
  status: 'approved' | 'sent' | 'partially_received' | 'received';
  expectedOffset: number;
  received?: boolean;
  items: { materialCode: string; description: string; unit: string; qty: number; rate: number }[];
}

export interface ShowcaseProject {
  code: string;
  name: string;
  projectType: 'building' | 'infrastructure' | 'industrial' | 'fitout' | 'mixed';
  status: 'planning' | 'active' | 'on_hold' | 'delayed' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  client: string;
  address: string;
  city: string;
  start: number;
  end: number;
  contractValue: number;
  approvedBudget: number;
  phases: PhaseSpec[];
  tasks: TaskSpec[];
  milestones: { name: string; due: number; amount: number; status: 'pending' | 'in_progress' | 'completed' | 'missed' }[];
  risks: { title: string; description: string; probability: string; impact: string; severity: string; status: string }[];
  issues: { title: string; description: string; severity: string; status: string; due: number }[];
  buildings: BuildingSpec[];
  /** Project-level sheets without a floor (site plans, sections, alignments). */
  projectDrawings?: { number: string; title: string; discipline: string; category: string; scale: string }[];
  boq: { title: string; description: string; status: 'draft' | 'submitted' | 'approved'; items: BoqItemSpec[] };
  costCodes: { code: string; name: string; budget: number }[];
  materials: MaterialSpec[];
  suppliers: SupplierSpec[];
  purchases: PurchaseSpec[];
  expenses: { description: string; supplierKey: string; amount: number; costCode: string; offset: number; status: 'approved' | 'submitted' }[];
  quality: {
    inspections: { number: string; title: string; location: string; offset: number; status: string; result: 'pass' | 'fail' | 'conditional' | null }[];
    ncrs: { number: string; title: string; description: string; severity: string; status: string }[];
  };
  safety: { type: string; offset: number; description: string; severity: string; action: string; status: 'open' | 'closed' }[];
  documents: { title: string; category: string; description: string; status: string; visibility?: 'internal' | 'client' }[];
  rfis: { number: string; subject: string; question: string; status: 'open' | 'responded' | 'closed'; priority: string; offset: number }[];
  approvals: { title: string; entityType: string; notes: string }[];
  contracts: { number: string; title: string; type: 'main' | 'subcontract' | 'consultancy' | 'supply'; counterparty: string; value: number; status: 'active' | 'completed' }[];
  dprs: { offset: number; workforce: number; completed: string; delays: string; weather: string; status: 'submitted' | 'verified' }[];
  equipment: { code: string; name: string; type: string; rate: number; status: string }[];
  /** Drawings created in addition to one GA per floor. */
  extraSheets?: { number: string; title: string; discipline: string; category: string; scale: string }[];
}

export const crewNames = [
  'Rahul Kumar',
  'Mohammed Aslam',
  'Suresh Patel',
  'Ajith Singh',
  'Bilal Ahmed',
  'Deepak Rai',
  'Joseph Mwangi',
  'Arun Prasad',
];

export const crewSkills = ['Steel fixer', 'Carpenter', 'Mason', 'Electrician', 'Plumber', 'General labour', 'Scaffolder', 'Plant operator'];

/** Sum of BOQ line amounts, used to keep totals consistent with the item rows. */
export function boqSubtotal(items: readonly BoqItemSpec[]): number {
  return items.reduce((sum, item) => sum + item.qty * item.rate, 0);
}
