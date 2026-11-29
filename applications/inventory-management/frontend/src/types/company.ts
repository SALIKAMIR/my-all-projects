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
