export type StockState = 'healthy' | 'low' | 'out';

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  hsn_code: string;
  category_id: number | null;
  supplier_id: number | null;
  category_name: string | null;
  category_color: string | null;
  supplier_name: string | null;
  cost_price: number;
  sell_price: number;
  gst_rate: number;
  stock: number;
  reorder_level: number;
  unit: string;
  location: string;
  barcode: string;
  emoji: string;
  status: string;
  created_at: string;
  updated_at: string;
  stock_state: StockState;
  cost_value: number;
  retail_value: number;
  margin_pct: number;
}

export interface Movement {
  id: number;
  product_id: number;
  type: 'in' | 'out' | 'set' | 'adjust';
  quantity: number;
  reason: string;
  reference: string;
  unit_cost: number;
  actor: string;
  created_at: string;
  product_name: string;
  sku: string;
  emoji: string;
  unit: string;
  category_color: string | null;
}

export interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
  product_count?: number;
  units?: number;
  value?: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  address: string;
  pincode: string;
  state: string;
  gstin: string;
  notes: string;
  created_at: string;
  product_count?: number;
  stock_value?: number;
  order_count?: number;
  spend?: number;
  attention_count?: number;
}

export interface PurchaseItem {
  id: number;
  purchase_id: number;
  product_id: number;
  quantity: number;
  unit_cost: number;
  hsn_code: string;
  taxable_value: number;
  gst_amount: number;
  gst_rate: number;
  name: string;
  sku: string;
  emoji: string;
  stock: number;
  unit: string;
}

export interface Purchase {
  id: number;
  po_number: string;
  supplier_id: number | null;
  supplier_name: string | null;
  supplier_gstin: string;
  status: 'pending' | 'received' | 'cancelled';
  expected_date: string | null;
  notes: string;
  subtotal: number;
  gst_total: number;
  total: number;
  created_at: string;
  received_at: string | null;
  line_count: number;
  units: number;
  items?: PurchaseItem[];
}

export interface SaleItem {
  id: number;
  sale_id: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  hsn_code: string;
  taxable_value: number;
  gst_amount: number;
  gst_rate: number;
  tcs_amount: number;
  tds_amount: number;
  name: string;
  sku: string;
  emoji: string;
}

export interface Sale {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string;
  customer_gstin: string;
  shipping_state: string;
  customer_type: string;
  payment_method: string;
  subtotal: number;
  discount: number;
  gst_total: number;
  cess: number;
  tcs_total: number;
  tds_total: number;
  total: number;
  cost_total: number;
  created_at: string;
  line_count: number;
  units: number;
  items?: SaleItem[];
}

export interface ActivityEntry {
  id: number;
  action: string;
  entity: string;
  entity_id: number | null;
  details: string;
  tone: string;
  created_at: string;
}

export interface DashboardData {
  kpis: {
    products: number;
    units: number;
    cost_value: number;
    retail_value: number;
    potential_profit: number;
    low: number;
    out: number;
    suppliers: number;
    customers?: number;
    categories: number;
    revenue_30d: number;
    profit_30d: number;
    net_profit?: number;
    expenses?: number;
    purchases_spend?: number;
    orders_30d: number;
    avg_order: number;
    revenue_growth: number;
    units_in_30d: number;
    units_out_30d: number;
    margin_pct: number;
    health_pct: number;
    revenue_prev: number;
    turnover_ratio?: number;
    dead_stock_valuation?: number;
    pending_receiving_count?: number;
    pending_receiving_val?: number;
    pending_transfers_count?: number;
    pending_transfers_qty?: number;
  };
  revenueSeries: { month: string; label: string; revenue: number; cost: number; profit: number; orders: number }[];
  categoryBreakdown: { name: string; color: string; products: number; units: number; value: number }[];
  lowStock: {
    id: number;
    name: string;
    sku: string;
    stock: number;
    reorder_level: number;
    emoji: string;
    unit: string;
    cost_price: number;
    category_name: string | null;
    category_color: string | null;
  }[];
  topProducts: { id: number; name: string; sku: string; emoji: string; units: number; revenue: number }[];
  deadStock?: { id: number; name: string; sku: string; stock: number; cost_price: number; valuation: number }[];
  recentActivity: ActivityEntry[];
  weekFlow: { day: string; inbound: number; outbound: number }[];
}

export interface ReportsData {
  valuation: { name: string; color: string; products: number; units: number; cost_value: number; retail_value: number }[];
  monthly: { month: string; revenue: number; cost: number; profit: number; orders: number }[];
  paymentMix: { method: string; total: number; orders: number }[];
  topSellers: {
    id: number;
    name: string;
    sku: string;
    emoji: string;
    category_name: string | null;
    category_color: string | null;
    units: number;
    revenue: number;
    profit: number;
  }[];
  supplierSpend: { id: number; name: string; products: number; spend: number; orders: number }[];
  deadStock: { id: number; name: string; sku: string; emoji: string; stock: number; tied_capital: number; last_sold: string | null }[];
  health: { healthy: number; low: number; out: number };
  totals: {
    lifetime_revenue: number;
    lifetime_profit: number;
    lifetime_orders: number;
    stock_cost: number;
    stock_retail: number;
    avg_order: number;
  };
}

export interface ProductListResponse {
  items: Product[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  summary: { products: number; units: number; cost_value: number; retail_value: number; low: number; out: number };
}

export interface Warehouse {
  id: number;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  contact_name: string;
  phone: string;
  email: string;
  is_active: number;
  created_at: string;
  product_count?: number;
  total_units?: number;
  stock_value?: number;
}

export interface WarehouseProduct {
  id: number;
  product_id: number;
  name: string;
  sku: string;
  emoji: string;
  cost_price: number;
  sell_price: number;
  gst_rate: number;
  stock: number;
  reorder_level: number;
  location_bin: string;
  updated_at: string;
  value?: number;
  batch_id?: number;
  batch_number?: string;
  exp_date?: string;
  batch_qty?: number;
  batch_cost?: number;
}

export interface WarehouseProductListResponse {
  warehouse: Warehouse;
  products: WarehouseProduct[];
  total_units: number;
  total_value: number;
  items: WarehouseProduct[];
}

export interface StockTransfer {
  id: number;
  transfer_number: string;
  from_warehouse_id: number;
  to_warehouse_id: number;
  from_warehouse_name?: string;
  from_warehouse_code?: string;
  to_warehouse_name?: string;
  to_warehouse_code?: string;
  status: string;
  notes: string;
  created_at: string;
  completed_at?: string;
  item_count?: number;
  total_qty?: number;
  items?: TransferItem[];
}

export interface TransferItem {
  id: number;
  transfer_id: number;
  product_id: number;
  batch_id?: number;
  quantity: number;
  unit_cost: number;
  product_name?: string;
  sku?: string;
  emoji?: string;
  cost_price?: number;
  batch_number?: string;
  exp_date?: string;
  batch_available?: number;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
  phone: string;
  gstin: string;
  address: string;
  state: string;
  city: string;
  pincode: string;
  customer_type: string;
  credit_limit: number;
  outstanding: number;
  notes: string;
  is_active: number;
  created_at: string;
  invoice_count?: number;
  open_invoices?: number;
  invoices?: CustomerInvoice[];
  payments?: CustomerPayment[];
}

export interface CustomerInvoice {
  id: number;
  invoice_number: string;
  customer_id: number;
  sale_id?: number;
  date: string;
  subtotal: number;
  discount: number;
  gst_total: number;
  cess: number;
  tcs_total: number;
  tds_total: number;
  total: number;
  amount_paid: number;
  amount_due: number;
  status: string;
  due_date?: string;
  notes: string;
  created_at: string;
  order_number?: string;
  payment_method?: string;
  item_count?: number;
  customer_name?: string;
  customer_gstin?: string;
  items?: SaleItem[];
}

export interface CustomerPayment {
  id: number;
  payment_number: string;
  customer_id: number;
  invoice_id?: number;
  amount: number;
  payment_method: string;
  reference: string;
  notes: string;
  recorded_at: string;
  customer_name?: string;
  invoice_number?: string;
  invoice_status?: string;
  invoice_total?: number;
}

export interface Return {
  id: number;
  return_number: string;
  sale_id?: number;
  customer_id?: number;
  customer_name: string;
  customer_gstin?: string;
  customer_type?: string;
  reason: string;
  status: string;
  return_date: string;
  processed_at?: string;
  notes: string;
  created_at: string;
  order_number?: string;
  payment_method?: string;
  subtotal?: number;
  gst_total?: number;
  tcs_total?: number;
  tds_total?: number;
  item_count?: number;
  total_amount?: number;
  items?: ReturnItem[];
}

export interface ReturnItem {
  id: number;
  return_id: number;
  product_id: number;
  quantity: number;
  unit_price: number;
  taxable_value: number;
  gst_amount: number;
  tcs_amount: number;
  tds_amount: number;
  amount: number;
  restocked: number;
  notes: string;
  created_at: string;
  name: string;
  sku: string;
  emoji: string;
  hsn_code: string;
  cost_price: number;
}

export interface DebitNote {
  id: number;
  dn_number: string;
  return_id?: number;
  customer_id?: number;
  reason: string;
  amount: number;
  status: string;
  issue_date: string;
  notes: string;
  created_at: string;
  customer_name?: string;
  customer_gstin?: string;
  return_number?: string;
  return_reason?: string;
}

export interface Batch {
  id: number;
  batch_number: string;
  product_id: number;
  warehouse_id?: number;
  quantity: number;
  mfg_date?: string;
  exp_date?: string;
  cost_price: number;
  supplier_id?: number;
  po_number?: string;
  status: string;
  created_at: string;
  product_name?: string;
  product_sku?: string;
  product_emoji?: string;
  product_gst_rate?: number;
  supplier_name?: string;
  warehouse_name?: string;
  warehouse_code?: string;
  stock_by_batch?: Batch[];
}

export interface ExpiryAlert {
  id: number;
  product_id: number;
  batch_id?: number;
  alert_date: string;
  quantity: number;
  days_remaining: number;
  severity: string;
  acknowledged: number;
  acknowledged_at?: string;
  created_at: string;
  product_name?: string;
  sku?: string;
  emoji?: string;
  batch_number?: string;
}

export interface ExpiryAlertResponse {
  items: ExpiryAlert[];
  total: number;
  page: number;
  pages: number;
  limit: number;
  summary?: { critical: number; warnings: number };
}

export interface GstSummary {
  period: string;
  filing_type: string;
  from_date: string;
  to_date: string;
  metrics: {
    total_outward_supply: number;
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_gst: number;
    total_cess: number;
    total_tcs: number;
    total_tds: number;
    total_value: number;
    invoice_count: number;
  };
  accounts: {
    total_outstanding: number;
    paid_invoice_count: number;
    total_invoices: number;
  };
  eway_bills: {
    active: number;
    expired: number;
  };
}

export interface Gstr1Row {
  invoice_number: string;
  invoice_date: string;
  customer_name: string;
  customer_gstin: string;
  place_of_supply: string;
  reverse_charge: string;
  taxable_value: number;
  igst_rate: number;
  igst_amount: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  cess_rate: number;
  cess_amount: number;
  total_value: number;
  TCS: number;
  TDS: number;
}

export interface Gstr1Response {
  period: string;
  from_date: string;
  to_date: string;
  rows: Gstr1Row[];
  totals: {
    total_outward_supply: number;
    total_igst: number;
    total_cgst: number;
    total_sgst: number;
    total_cess: number;
    total_gst: number;
    total_tcs: number;
    total_tds: number;
    invoice_count: number;
    total_value: number;
  };
}

export interface TcsLiabilityRow {
  invoice_number: string;
  customer_name: string;
  customer_gstin: string;
  invoice_date: string;
  taxable_value: number;
  tcs_rate: number;
  tcs_collected: number;
  tds_deducted: number;
  total_value: number;
}

export interface TcsLiabilityResponse {
  period: string;
  from_date: string;
  to_date: string;
  tcs_rate: number;
  details: TcsLiabilityRow[];
  totals: {
    total_taxable: number;
    tcs_collected: number;
    tcs_paid: number;
    'tcs_payable': number;
    tds_deducted: number;
    invoice_count: number;
    total_value: number;
  };
}

export interface EwayBill {
  id: number;
  eway_number: string;
  supplier_id?: number;
  customer_id?: number;
  document_number: string;
  document_type: string;
  supplier_name: string;
  customer_name: string;
  supplier_gstin: string;
  customer_gstin: string;
  from_place: string;
  to_place: string;
  vehicle_number: string;
  transport_type: string;
  distance: string;
  reason: string;
  total_value: number;
  status: string;
  generated_at?: string;
  expires_at?: string;
  notes: string;
  created_at: string;
  supplier_address?: string;
  customer_address?: string;
  is_expired?: boolean;
}

export interface GstPeriod {
  period_key: string;
  label: string;
  invoice_count: number;
  total_value: number;
  tcs_total: number;
  status: string;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  sku: string;
  name: string;
  attribute_name: string;
  attribute_value: string;
  barcode: string;
  cost_price: number | null;
  sell_price: number | null;
  stock: number;
  created_at: string;
}

export interface Expense {
  id: number;
  category: string;
  title: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  reference: string;
  description: string;
  created_at: string;
}

export interface CompanySettings {
  company_name?: string;
  company_gstin?: string;
  company_address?: string;
  company_state?: string;
  default_gst_rate?: string;
  currency?: string;
  [key: string]: string | undefined;
}

export interface CompanyProfile {
  id?: number;
  legal_name: string;
  trading_name: string;
  brand_name: string;
  logo?: string;
  description?: string;
  business_category?: string;
  industry?: string;
  business_type?: string;
  est_date?: string;
  reg_number?: string;
  gstin?: string;
  pan?: string;
  cin?: string;
  udyam?: string;
  registered_address?: string;
  operating_address?: string;
  country?: string;
  state?: string;
  city?: string;
  postal_code?: string;
  contact_number?: string;
  business_email?: string;
  website?: string;
  currency?: string;
  timezone?: string;
  financial_year?: string;
}

export interface CompanyOwner {
  id: number;
  full_name: string;
  designation: string;
  ownership_pct: number;
  email: string;
  phone: string;
  address: string;
  appointment_date: string;
  responsibilities: string;
  status: string;
  is_signatory: number;
}

export interface Employee {
  id: number;
  emp_id: string;
  full_name: string;
  email: string;
  phone: string;
  designation: string;
  department: string;
  branch: string;
  manager_id?: number | null;
  status: string;
  joining_date: string;
  work_location: string;
  assigned_role: string;
  salary: number;
}

export interface HrmAttendance {
  employee_id: number;
  emp_id: string;
  full_name: string;
  department: string;
  designation: string;
  attendance_status: string;
  check_in?: string;
  check_out?: string;
  notes?: string;
}

export interface HrmLeave {
  id: number;
  employee_id: number;
  full_name: string;
  department: string;
  emp_id: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  days: number;
  reason: string;
  status: string;
}

export interface HrmPayroll {
  employee_id: number;
  emp_id: string;
  full_name: string;
  department: string;
  salary: number;
  net_salary: number;
  payment_status: string;
  payment_date?: string;
  reference?: string;
}

export interface CrmLead {
  id: number;
  name: string;
  company: string;
  email: string;
  phone: string;
  source: string;
  status: string;
  estimated_value: number;
  notes: string;
  assigned_agent?: string;
  created_at: string;
}

export interface CrmDeal {
  id: number;
  title: string;
  lead_id?: number | null;
  customer_id?: number | null;
  lead_name?: string;
  customer_name?: string;
  stage: string;
  deal_value: number;
  probability: number;
  expected_close: string;
  assigned_agent?: string;
  notes: string;
}

export interface RawMaterial {
  id: number;
  material_code: string;
  name: string;
  category: string;
  unit: string;
  current_stock: number;
  reorder_level: number;
  cost_per_unit: number;
  supplier_name?: string;
}

export interface RawMaterialUsage {
  id: number;
  material_name: string;
  unit: string;
  product_name?: string;
  quantity_used: number;
  wastage_qty: number;
  reason: string;
  reference: string;
  recorded_at: string;
}

export interface AutomationRule {
  id: number;
  title: string;
  trigger_type: string;
  trigger_condition: string;
  action_type: string;
  action_payload: string;
  is_enabled: number;
  last_run_at?: string;
}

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

// ============================================================================
// ENTERPRISE ECOSYSTEM TYPES (10 Strategic Modules)
// ============================================================================

export interface WorkspaceChannel {
  id: number;
  name: string;
  department: string;
  description: string;
  is_pinned: number;
  created_at: string;
}

export interface WorkspaceMessage {
  id: number;
  channel_id: number | null;
  author: string;
  content: string;
  is_announcement: number;
  is_pinned: number;
  related_entity_type?: string;
  related_entity_id?: number | null;
  created_at: string;
}

export interface WorkspaceTask {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee: string;
  due_date?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface EnterpriseProject {
  id: number;
  code: string;
  title: string;
  description: string;
  owner: string;
  status: 'planned' | 'active' | 'on_hold' | 'completed';
  health: 'healthy' | 'at_risk' | 'critical';
  progress_pct: number;
  budget: number;
  start_date?: string | null;
  target_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectMilestone {
  id: number;
  project_id: number;
  title: string;
  due_date?: string | null;
  status: 'pending' | 'in_progress' | 'achieved';
  deliverables?: string;
  created_at: string;
}

export interface KnowledgeArticle {
  id: number;
  title: string;
  category: 'SOP' | 'Policy' | 'Guide' | 'Specification';
  department: string;
  content: string;
  author: string;
  tags?: string;
  version: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceTicket {
  id: number;
  ticket_number: string;
  title: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'pending_vendor' | 'resolved' | 'closed';
  requester: string;
  assignee: string;
  description: string;
  related_entity_type?: string;
  related_entity_id?: number | null;
  resolution_notes?: string;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InnovationIdea {
  id: number;
  title: string;
  submitter: string;
  stage: 'ideation' | 'evaluation' | 'prototyping' | 'adopted' | 'archived';
  target_timeline: string;
  impact_score: number;
  feasibility_score: number;
  votes_count: number;
  description: string;
  business_case: string;
  created_at: string;
  updated_at: string;
}

export interface EnterpriseContract {
  id: number;
  contract_number: string;
  title: string;
  counterparty: string;
  category: string;
  value: number;
  start_date?: string | null;
  end_date?: string | null;
  renewal_terms?: string;
  status: 'draft' | 'active' | 'review' | 'expired' | 'terminated';
  obligations?: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessEvent {
  id: number;
  title: string;
  category: 'operations' | 'milestone' | 'contract_renewal' | 'delivery' | 'audit' | 'maintenance' | 'corporate';
  start_date: string;
  end_date?: string | null;
  is_recurring: number;
  location: string;
  description?: string;
  related_entity_type?: string;
  related_entity_id?: number | null;
  created_at: string;
}

export interface MarketCompetitor {
  id: number;
  name: string;
  market_position: string;
  product_overlap: string;
  pricing_tier: 'economy' | 'mid' | 'premium';
  strengths: string;
  weaknesses: string;
  notes: string;
  created_at: string;
}

export interface MarketObservation {
  id: number;
  competitor_id?: number | null;
  title: string;
  category: string;
  observation_date: string;
  impact_assessment: 'low' | 'medium' | 'high';
  details: string;
  source_url?: string;
  created_at: string;
  competitor_name?: string;
}

export interface BusinessScenario {
  id: number;
  name: string;
  scenario_type: 'pricing_change' | 'demand_surge' | 'cost_inflation' | 'supplier_delay';
  demand_shift_pct: number;
  cost_inflation_pct: number;
  price_adjustment_pct: number;
  supplier_delay_days: number;
  simulation_results: string;
  description: string;
  created_at: string;
}

export interface IntegrationConnector {
  id: number;
  name: string;
  service_type: string;
  direction: 'inbound' | 'outbound' | 'bi-directional';
  status: 'connected' | 'pending_config' | 'error' | 'disabled';
  endpoint_url: string;
  auth_type: string;
  sync_interval_min: number;
  last_sync_at?: string | null;
  error_message?: string;
  created_at: string;
}




