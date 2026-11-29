import type { Customer } from './customers';

export interface UserAccount {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: string;
  employee_id?: number | null;
  app_inventory_access: number;
  app_hrm_access: number;
  app_crm_access: number;
  can_view_salary: number;
  is_active: number;
  employee_name?: string;
  department?: string;
  designation?: string;
}

export interface HrmShift {
  id: number;
  name: string;
  code: string;
  start_time: string;
  end_time: string;
  grace_period_mins: number;
  is_night_shift: number;
}

export interface HrmJobOpening {
  id: number;
  title: string;
  department: string;
  designation: string;
  openings_count: number;
  status: string;
  description: string;
  candidate_count?: number;
}

export interface HrmCandidate {
  id: number;
  job_id?: number;
  job_title?: string;
  full_name: string;
  email: string;
  phone: string;
  stage: string;
  resume_summary: string;
}

export interface HrmPerformanceReview {
  id: number;
  employee_id: number;
  full_name: string;
  department: string;
  designation: string;
  emp_id: string;
  review_period: string;
  score: number;
  manager_feedback: string;
  goals: string;
}

export interface CrmTicket {
  id: number;
  ticket_number: string;
  customer_id?: number;
  customer_name?: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assigned_to?: number;
  assigned_agent?: string;
  resolution_notes?: string;
  created_at: string;
}

export interface CrmActivity {
  id: number;
  deal_id?: number;
  lead_id?: number;
  deal_title?: string;
  lead_name?: string;
  type: string;
  title: string;
  scheduled_at: string;
  completed: number;
  notes: string;
}

export interface IntegrationEvent {
  id: number;
  idempotency_key: string;
  source_app: string;
  target_app: string;
  event_type: string;
  payload: string;
  status: string;
  error_message?: string;
  retry_count: number;
  created_at: string;
}

export interface SharedNotification {
  id: number;
  source_app: string;
  title: string;
  message: string;
  link: string;
  is_read: number;
  created_at: string;
}

export interface WarehouseLocation {
  id: number;
  warehouse_id: number;
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  barcode: string;
  capacity: number;
  is_active: number;
  created_at: string;
}

export interface StockReconciliationSession {
  id: number;
  session_code: string;
  warehouse_id: number;
  warehouse_name?: string;
  warehouse_code?: string;
  status: 'draft' | 'in_progress' | 'reviewed' | 'approved' | 'cancelled';
  total_items: number;
  total_discrepant_items: number;
  total_variance_cost: number;
  notes: string;
  conducted_by: string;
  approved_by: string;
  started_at: string;
  completed_at?: string;
  created_at: string;
}

export interface StockReconciliationItem {
  id: number;
  reconciliation_id: number;
  product_id: number;
  product_name: string;
  sku: string;
  unit: string;
  emoji?: string;
  expected_qty: number;
  counted_qty: number;
  variance_qty: number;
  unit_cost: number;
  variance_cost: number;
  reason_code: string;
  notes: string;
  is_adjusted: number;
  created_at: string;
}

export interface UniversalAuditLog {
  id: number;
  event_type: string;
  entity_type: string;
  entity_id: string;
  actor: string;
  summary: string;
  before_state?: string;
  after_state?: string;
  ip_address?: string;
  created_at: string;
}

export interface CustomerStatementEntry {
  id: number;
  doc_number: string;
  doc_type: 'invoice' | 'payment';
  debit: number;
  credit: number;
  balance: number;
  status: string;
  date: string;
}

export interface CustomerStatementResponse {
  customer: Customer;
  summary: {
    total_invoiced: number;
    total_paid: number;
    current_outstanding: number;
    credit_limit: number;
  };
  entries: CustomerStatementEntry[];
}
