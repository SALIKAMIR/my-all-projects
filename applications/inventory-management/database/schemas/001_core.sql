CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#22d3ee',
  icon TEXT NOT NULL DEFAULT 'box'
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  state TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  hsn_code TEXT DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  cost_price REAL NOT NULL DEFAULT 0,
  sell_price REAL NOT NULL DEFAULT 0,
  gst_rate REAL NOT NULL DEFAULT 5,
  stock INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 5,
  unit TEXT NOT NULL DEFAULT 'unit',
  location TEXT DEFAULT '',
  barcode TEXT DEFAULT '',
  emoji TEXT DEFAULT '\u{1F4E6}',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  value TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'staff',
  employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  app_inventory_access INTEGER NOT NULL DEFAULT 1,
  app_hrm_access INTEGER NOT NULL DEFAULT 0,
  app_crm_access INTEGER NOT NULL DEFAULT 0,
  can_view_salary INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS integration_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT UNIQUE,
  source_app TEXT NOT NULL,
  target_app TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  error_message TEXT DEFAULT '',
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shared_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  source_app TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  grace_period_mins INTEGER NOT NULL DEFAULT 15,
  is_night_shift INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_roster (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  shift_id INTEGER NOT NULL REFERENCES hrm_shifts(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(employee_id, date)
);

CREATE TABLE IF NOT EXISTS hrm_job_openings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  designation TEXT NOT NULL,
  openings_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',
  description TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER REFERENCES hrm_job_openings(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'applied',
  resume_summary TEXT DEFAULT '',
  converted_employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_performance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  review_period TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 85,
  manager_feedback TEXT DEFAULT '',
  goals TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(employee_id, review_period)
);

CREATE TABLE IF NOT EXISTS crm_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'inquiry',
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'open',
  assigned_to INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  resolution_notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_deal_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER NOT NULL REFERENCES crm_deals(id) ON DELETE CASCADE,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  deal_value REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(deal_id)
);

CREATE TABLE IF NOT EXISTS hrm_employee_docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  doc_name TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'id_proof',
  file_number TEXT DEFAULT '',
  expiry_date TEXT,
  notes TEXT DEFAULT '',
  is_test INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
  deal_id INTEGER REFERENCES crm_deals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  valid_until TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  terms TEXT DEFAULT '',
  is_test INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER NOT NULL REFERENCES crm_quotations(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  discount_pct REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  line_total REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS crm_sales_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL,
  target_amount REAL NOT NULL DEFAULT 100000,
  achieved_amount REAL NOT NULL DEFAULT 0,
  deals_target INTEGER NOT NULL DEFAULT 5,
  deals_achieved INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  is_test INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(employee_id, period_month)
);

CREATE TABLE IF NOT EXISTS company_profile (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  legal_name TEXT NOT NULL DEFAULT 'ESSENZIAT Retail Pvt Ltd',
  trading_name TEXT NOT NULL DEFAULT 'ESSENZIAT Universal Retail OS',
  brand_name TEXT NOT NULL DEFAULT 'ESSENZIAT',
  logo TEXT DEFAULT '',
  description TEXT DEFAULT 'Enterprise Universal Retail & Inventory Operating System',
  business_category TEXT DEFAULT 'Omnichannel Retail & Wholesale',
  industry TEXT DEFAULT 'Apparel, Footwear & General Retail',
  business_type TEXT DEFAULT 'Private Limited',
  est_date TEXT DEFAULT '2020-01-01',
  reg_number TEXT DEFAULT 'U74999MH2020PTC123456',
  gstin TEXT DEFAULT '27AABCE1234F1Z5',
  pan TEXT DEFAULT 'AABCE1234F',
  cin TEXT DEFAULT 'L12345MH2020PLC123456',
  udyam TEXT DEFAULT 'UDYAM-MH-01-0012345',
  registered_address TEXT DEFAULT 'Plot 42, Tech Park, Andheri East, Mumbai, MH, 400069',
  operating_address TEXT DEFAULT 'Main Store, Fashion Avenue, Mumbai, MH, 400001',
  country TEXT DEFAULT 'India',
  state TEXT DEFAULT 'Maharashtra',
  city TEXT DEFAULT 'Mumbai',
  postal_code TEXT DEFAULT '400001',
  contact_number TEXT DEFAULT '+91 98765 00000',
  business_email TEXT DEFAULT 'contact@essenziat.io',
  website TEXT DEFAULT 'https://essenziat.io',
  currency TEXT DEFAULT 'INR',
  timezone TEXT DEFAULT 'Asia/Kolkata',
  financial_year TEXT DEFAULT 'Apr - Mar',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS company_owners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT 'Founder & Managing Director',
  ownership_pct REAL NOT NULL DEFAULT 50.0,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  appointment_date TEXT DEFAULT '',
  responsibilities TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  is_signatory INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  emp_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  designation TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Operations',
  branch TEXT NOT NULL DEFAULT 'Main Hub',
  manager_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active',
  joining_date TEXT NOT NULL DEFAULT (date('now')),
  work_location TEXT DEFAULT 'Headquarters',
  assigned_role TEXT NOT NULL DEFAULT 'staff',
  emergency_contact TEXT DEFAULT '',
  salary REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  check_in TEXT,
  check_out TEXT,
  status TEXT NOT NULL DEFAULT 'present',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(employee_id, date)
);

CREATE TABLE IF NOT EXISTS hrm_leaves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  leave_type TEXT NOT NULL DEFAULT 'casual',
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  days INTEGER NOT NULL DEFAULT 1,
  reason TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  approved_by INTEGER REFERENCES employees(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS hrm_payroll (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  period_month TEXT NOT NULL,
  basic_salary REAL NOT NULL DEFAULT 0,
  allowances REAL NOT NULL DEFAULT 0,
  deductions REAL NOT NULL DEFAULT 0,
  net_salary REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'processed',
  payment_date TEXT,
  reference TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(employee_id, period_month)
);

CREATE TABLE IF NOT EXISTS crm_leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  company TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  source TEXT DEFAULT 'Walk-in',
  status TEXT NOT NULL DEFAULT 'new',
  estimated_value REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  assigned_to INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_deals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  lead_id INTEGER REFERENCES crm_leads(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'qualification',
  deal_value REAL NOT NULL DEFAULT 0,
  probability INTEGER NOT NULL DEFAULT 20,
  expected_close TEXT,
  assigned_to INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crm_activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER REFERENCES crm_deals(id) ON DELETE CASCADE,
  lead_id INTEGER REFERENCES crm_leads(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'call',
  title TEXT NOT NULL,
  scheduled_at TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS raw_materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'Fabric',
  unit TEXT NOT NULL DEFAULT 'meter',
  current_stock REAL NOT NULL DEFAULT 0,
  reorder_level REAL NOT NULL DEFAULT 10,
  cost_per_unit REAL NOT NULL DEFAULT 0,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS raw_material_usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  quantity_used REAL NOT NULL,
  wastage_qty REAL NOT NULL DEFAULT 0,
  reason TEXT DEFAULT 'Production batch',
  reference TEXT DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS automations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  trigger_type TEXT NOT NULL,
  trigger_condition TEXT DEFAULT '',
  action_type TEXT NOT NULL,
  action_payload TEXT DEFAULT '',
  is_enabled INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  attribute_name TEXT DEFAULT 'Size',
  attribute_value TEXT NOT NULL,
  barcode TEXT DEFAULT '',
  cost_price REAL,
  sell_price REAL,
  stock INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  amount REAL NOT NULL,
  expense_date TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  reference TEXT DEFAULT '',
  description TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  reason TEXT DEFAULT '',
  reference TEXT DEFAULT '',
  unit_cost REAL NOT NULL DEFAULT 0,
  actor TEXT NOT NULL DEFAULT 'operator',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  reason TEXT DEFAULT '',
  reference TEXT DEFAULT '',
  unit_cost REAL NOT NULL DEFAULT 0,
  actor TEXT NOT NULL DEFAULT 'operator',
  adjustment_value REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in',
  customer_gstin TEXT DEFAULT '',
  shipping_state TEXT DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT 'individual',
  payment_method TEXT NOT NULL DEFAULT 'card',
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  gst_total REAL NOT NULL DEFAULT 0,
  cess REAL NOT NULL DEFAULT 0,
  tcs_total REAL NOT NULL DEFAULT 0,
  tds_total REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  cost_total REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tcs_tds_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER REFERENCES sales(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  rate REAL NOT NULL DEFAULT 0,
  taxable_amount REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  description TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL DEFAULT 0,
  unit_cost REAL NOT NULL DEFAULT 0,
  hsn_code TEXT DEFAULT '',
  taxable_value REAL NOT NULL DEFAULT 0,
  gst_amount REAL NOT NULL DEFAULT 0,
  gst_rate REAL NOT NULL DEFAULT 0,
  tcs_amount REAL NOT NULL DEFAULT 0,
  tds_amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sale_item_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_item_id INTEGER NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sale_item_batches_item ON sale_item_batches(sale_item_id);
CREATE INDEX IF NOT EXISTS idx_sale_item_batches_batch ON sale_item_batches(batch_id);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_number TEXT NOT NULL UNIQUE,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  supplier_gstin TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  expected_date TEXT,
  notes TEXT DEFAULT '',
  subtotal REAL NOT NULL DEFAULT 0,
  gst_total REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  received_at TEXT
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  hsn_code TEXT DEFAULT '',
  taxable_value REAL NOT NULL DEFAULT 0,
  gst_amount REAL NOT NULL DEFAULT 0,
  gst_rate REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT DEFAULT '',
  tone TEXT NOT NULL DEFAULT 'cyan',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- === NEW MODULES ===

CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  contact_name TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_warehouse (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  stock INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 0,
  location_bin TEXT DEFAULT '',
  last_counted TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(product_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_number TEXT NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  mfg_date TEXT,
  exp_date TEXT,
  cost_price REAL NOT NULL DEFAULT 0,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  po_number TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer_number TEXT NOT NULL UNIQUE,
  from_warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  to_warehouse_id INTEGER REFERENCES warehouses(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transfer_id INTEGER NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES batches(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL,
  unit_cost REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  gstin TEXT DEFAULT '',
  address TEXT DEFAULT '',
  state TEXT DEFAULT '',
  city TEXT DEFAULT '',
  pincode TEXT DEFAULT '',
  customer_type TEXT NOT NULL DEFAULT 'individual',
  credit_limit REAL NOT NULL DEFAULT 0,
  outstanding REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  gst_total REAL NOT NULL DEFAULT 0,
  cess REAL NOT NULL DEFAULT 0,
  tcs_total REAL NOT NULL DEFAULT 0,
  tds_total REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  amount_due REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unpaid',
  due_date TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS customer_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  invoice_id INTEGER REFERENCES customer_invoices(id) ON DELETE SET NULL,
  amount REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  reference TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_number TEXT NOT NULL UNIQUE,
  sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT 'Walk-in',
  reason TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested',
  return_date TEXT,
  processed_at TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS return_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL DEFAULT 0,
  taxable_value REAL NOT NULL DEFAULT 0,
  gst_amount REAL NOT NULL DEFAULT 0,
  tcs_amount REAL NOT NULL DEFAULT 0,
  tds_amount REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  restocked INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS return_item_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_item_id INTEGER NOT NULL REFERENCES return_items(id) ON DELETE CASCADE,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_return_item_batches_item ON return_item_batches(return_item_id);
CREATE INDEX IF NOT EXISTS idx_return_item_batches_batch ON return_item_batches(batch_id);

CREATE TABLE IF NOT EXISTS debit_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dn_number TEXT NOT NULL UNIQUE,
  return_id INTEGER REFERENCES returns(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  reason TEXT DEFAULT '',
  amount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'issued',
  issue_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS expiry_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
  alert_date TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  days_remaining INTEGER NOT NULL DEFAULT 0,
  severity TEXT NOT NULL DEFAULT 'warning',
  acknowledged INTEGER NOT NULL DEFAULT 0,
  acknowledged_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS eway_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eway_number TEXT NOT NULL UNIQUE,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  document_number TEXT,
  document_type TEXT NOT NULL DEFAULT 'invoice',
  supplier_name TEXT DEFAULT '',
  customer_name TEXT DEFAULT '',
  supplier_gstin TEXT DEFAULT '',
  customer_gstin TEXT DEFAULT '',
  from_place TEXT DEFAULT '',
  to_place TEXT DEFAULT '',
  vehicle_number TEXT DEFAULT '',
  transport_type TEXT NOT NULL DEFAULT 'road',
  distance TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  total_value REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  generated_at TEXT,
  expires_at TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gst_compliance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_key TEXT NOT NULL UNIQUE,
  filing_type TEXT NOT NULL,
  total_outward_supply REAL NOT NULL DEFAULT 0,
  total_cgst REAL NOT NULL DEFAULT 0,
  total_sgst REAL NOT NULL DEFAULT 0,
  total_igst REAL NOT NULL DEFAULT 0,
  total_gst REAL NOT NULL DEFAULT 0,
  total_taxable REAL NOT NULL DEFAULT 0,
  total_tcs REAL NOT NULL DEFAULT 0,
  total_tds REAL NOT NULL DEFAULT 0,
  total_cess REAL NOT NULL DEFAULT 0,
  invoice_count INTEGER NOT NULL DEFAULT 0,
  shipped_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  filed_at TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_hsn ON products(hsn_code);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_products_gst ON products(gst_rate);
CREATE INDEX IF NOT EXISTS idx_movements_product ON movements(product_id);
CREATE INDEX IF NOT EXISTS idx_movements_created ON movements(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON purchase_items(product_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity(created_at);
CREATE INDEX IF NOT EXISTS idx_tcs_tds_sale ON tcs_tds_ledger(sale_id);
CREATE INDEX IF NOT EXISTS idx_tcs_tds_type ON tcs_tds_ledger(type);
CREATE INDEX IF NOT EXISTS idx_warehouse_product ON product_warehouse(product_id);
CREATE INDEX IF NOT EXISTS idx_warehouse_warehouse ON product_warehouse(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_batch_product ON batches(product_id);
CREATE INDEX IF NOT EXISTS idx_batch_expiry ON batches(exp_date);
CREATE INDEX IF NOT EXISTS idx_transfer_from ON stock_transfers(from_warehouse_id);
CREATE INDEX IF NOT EXISTS idx_transfer_to ON stock_transfers(to_warehouse_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_customer ON customer_invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_invoices_status ON customer_invoices(status);
CREATE INDEX IF NOT EXISTS idx_returns_sale ON returns(sale_id);
CREATE INDEX IF NOT EXISTS idx_expiry_product ON expiry_alerts(product_id);
CREATE INDEX IF NOT EXISTS idx_expiry_acknowledged ON expiry_alerts(acknowledged);
CREATE INDEX IF NOT EXISTS idx_eway_supplier ON eway_bills(supplier_id);
CREATE INDEX IF NOT EXISTS idx_eway_status ON eway_bills(status);
CREATE INDEX IF NOT EXISTS idx_gst_period ON gst_compliance(period_key);
CREATE INDEX IF NOT EXISTS idx_gst_status ON gst_compliance(status);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_cat ON expenses(category);

-- Enterprise Warehouse Hierarchy (Warehouse -> Zone -> Aisle -> Rack -> Shelf -> Bin)
CREATE TABLE IF NOT EXISTS warehouse_locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  zone TEXT NOT NULL DEFAULT 'Main',
  aisle TEXT NOT NULL DEFAULT 'A',
  rack TEXT NOT NULL DEFAULT '01',
  shelf TEXT NOT NULL DEFAULT '1',
  bin TEXT NOT NULL DEFAULT '01',
  barcode TEXT DEFAULT '',
  capacity INTEGER DEFAULT 100,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(warehouse_id, zone, aisle, rack, shelf, bin)
);

-- Stock Reconciliation Sessions and Items
CREATE TABLE IF NOT EXISTS stock_reconciliations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_code TEXT NOT NULL UNIQUE,
  warehouse_id INTEGER NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft', -- draft, in_progress, reviewed, approved, cancelled
  total_items INTEGER NOT NULL DEFAULT 0,
  total_discrepant_items INTEGER NOT NULL DEFAULT 0,
  total_variance_cost REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  conducted_by TEXT DEFAULT 'Auditor',
  approved_by TEXT DEFAULT '',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_reconciliation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reconciliation_id INTEGER NOT NULL REFERENCES stock_reconciliations(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  expected_qty INTEGER NOT NULL DEFAULT 0,
  counted_qty INTEGER NOT NULL DEFAULT 0,
  variance_qty INTEGER NOT NULL DEFAULT 0,
  unit_cost REAL NOT NULL DEFAULT 0,
  variance_cost REAL NOT NULL DEFAULT 0,
  reason_code TEXT DEFAULT 'cycle_count',
  notes TEXT DEFAULT '',
  is_adjusted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Universal Audit Timeline Ledger (Immutable & Traceable)
CREATE TABLE IF NOT EXISTS universal_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL, -- create, update, delete, adjust, approve, reconcile, transfer, receive, sell
  entity_type TEXT NOT NULL, -- product, stock, purchase, sale, transfer, customer, organization, settings
  entity_id TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  summary TEXT NOT NULL,
  before_state TEXT,
  after_state TEXT,
  ip_address TEXT DEFAULT '127.0.0.1',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recon_wh ON stock_reconciliations(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_recon_items ON stock_reconciliation_items(reconciliation_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON universal_audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON universal_audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_wh_locations ON warehouse_locations(warehouse_id);

-- ========================================================================
-- ENTERPRISE ECOSYSTEM EXTENSIONS (10 Strategic Modules)
-- ========================================================================

-- 1. Workspace & Collaboration
CREATE TABLE IF NOT EXISTS workspace_channels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL DEFAULT 'General',
  description TEXT DEFAULT '',
  is_pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workspace_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER REFERENCES workspace_channels(id) ON DELETE CASCADE,
  author TEXT NOT NULL DEFAULT 'Operations Lead',
  content TEXT NOT NULL,
  is_announcement INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  related_entity_type TEXT DEFAULT '',
  related_entity_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workspace_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo', -- todo, in_progress, review, done
  priority TEXT NOT NULL DEFAULT 'medium', -- low, medium, high, urgent
  assignee TEXT NOT NULL DEFAULT 'Unassigned',
  due_date TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Projects & Strategic Initiatives
CREATE TABLE IF NOT EXISTS enterprise_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  owner TEXT NOT NULL DEFAULT 'Executive Lead',
  status TEXT NOT NULL DEFAULT 'planned', -- planned, active, on_hold, completed
  health TEXT NOT NULL DEFAULT 'healthy', -- healthy, at_risk, critical
  progress_pct INTEGER NOT NULL DEFAULT 0,
  budget REAL NOT NULL DEFAULT 0,
  start_date TEXT,
  target_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS project_milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES enterprise_projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, achieved
  deliverables TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Knowledge & SOP Centre
CREATE TABLE IF NOT EXISTS knowledge_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SOP', -- SOP, Policy, Guide, Specification
  department TEXT NOT NULL DEFAULT 'Operations',
  content TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'Quality Lead',
  tags TEXT DEFAULT '',
  version TEXT NOT NULL DEFAULT '1.0',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Service Desk & Support
CREATE TABLE IF NOT EXISTS service_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General', -- Inventory, Logistics, Billing, Warehouse, IT
  priority TEXT NOT NULL DEFAULT 'normal', -- low, normal, high, critical
  status TEXT NOT NULL DEFAULT 'open', -- open, in_progress, pending_vendor, resolved, closed
  requester TEXT NOT NULL DEFAULT 'Internal Staff',
  assignee TEXT NOT NULL DEFAULT 'Support Pool',
  description TEXT DEFAULT '',
  related_entity_type TEXT DEFAULT '',
  related_entity_id INTEGER,
  resolution_notes TEXT DEFAULT '',
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Product & Innovation Lab
CREATE TABLE IF NOT EXISTS innovation_ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  submitter TEXT NOT NULL DEFAULT 'Product Strategy',
  stage TEXT NOT NULL DEFAULT 'ideation', -- ideation, evaluation, prototyping, adopted, archived
  target_timeline TEXT DEFAULT 'Q3',
  impact_score INTEGER NOT NULL DEFAULT 7,
  feasibility_score INTEGER NOT NULL DEFAULT 8,
  votes_count INTEGER NOT NULL DEFAULT 1,
  description TEXT DEFAULT '',
  business_case TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Contracts & Commitments
CREATE TABLE IF NOT EXISTS enterprise_contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  counterparty TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Vendor', -- Vendor, Customer, Facility, Logistics, Software
  value REAL NOT NULL DEFAULT 0,
  start_date TEXT,
  end_date TEXT,
  renewal_terms TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active', -- draft, active, review, expired, terminated
  obligations TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 7. Business Calendar & Events
CREATE TABLE IF NOT EXISTS business_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'operations', -- milestone, contract_renewal, delivery, audit, maintenance, corporate
  start_date TEXT NOT NULL,
  end_date TEXT,
  is_recurring INTEGER NOT NULL DEFAULT 0,
  location TEXT DEFAULT 'Headquarters',
  description TEXT DEFAULT '',
  related_entity_type TEXT DEFAULT '',
  related_entity_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. Market & Research Observatory
CREATE TABLE IF NOT EXISTS market_competitors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  market_position TEXT DEFAULT 'Challenger',
  product_overlap TEXT DEFAULT '',
  pricing_tier TEXT DEFAULT 'mid', -- economy, mid, premium
  strengths TEXT DEFAULT '',
  weaknesses TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS market_observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  competitor_id INTEGER REFERENCES market_competitors(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'pricing', -- pricing, product_launch, campaign, strategy
  observation_date TEXT NOT NULL,
  impact_assessment TEXT NOT NULL DEFAULT 'medium',
  details TEXT DEFAULT '',
  source_url TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 9. Scenario & Simulation Studio (Isolated Simulation Sandbox Data)
CREATE TABLE IF NOT EXISTS business_scenarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scenario_type TEXT NOT NULL DEFAULT 'pricing_change', -- pricing_change, demand_surge, cost_inflation, supplier_delay
  demand_shift_pct REAL NOT NULL DEFAULT 0,
  cost_inflation_pct REAL NOT NULL DEFAULT 0,
  price_adjustment_pct REAL NOT NULL DEFAULT 0,
  supplier_delay_days INTEGER NOT NULL DEFAULT 0,
  simulation_results TEXT NOT NULL DEFAULT '{}',
  description TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Integration & Data Exchange Hub
CREATE TABLE IF NOT EXISTS integration_connectors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  service_type TEXT NOT NULL, -- sap_erp, tally_prime, custom_webhook, shopify_order_sync, logistics_tracking
  direction TEXT NOT NULL DEFAULT 'bi-directional', -- inbound, outbound, bi-directional
  status TEXT NOT NULL DEFAULT 'pending_config', -- connected, pending_config, error, disabled
  endpoint_url TEXT DEFAULT '',
  auth_type TEXT DEFAULT 'api_key',
  sync_interval_min INTEGER NOT NULL DEFAULT 60,
  last_sync_at TEXT,
  error_message TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_proj_code ON enterprise_projects(code);
CREATE INDEX IF NOT EXISTS idx_tickets_num ON service_tickets(ticket_number);
CREATE INDEX IF NOT EXISTS idx_contracts_num ON enterprise_contracts(contract_number);
CREATE INDEX IF NOT EXISTS idx_events_date ON business_events(start_date);

-- migrate legacy 'tax' column out of sales (older schema)
-- skip gracefully if column already gone
