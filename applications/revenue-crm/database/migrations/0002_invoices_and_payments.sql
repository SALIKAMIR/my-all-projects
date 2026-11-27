-- ESSENZIAT REVENUE OS - Migration 0002: Invoicing & Payment Processing Lifecycle
-- Adds complete Lead-to-Cash financial infrastructure

-- 1. Invoices
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  sales_order_id TEXT,
  quotation_id TEXT,
  deal_id TEXT,
  company_id TEXT,
  contact_id TEXT,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  billing_address TEXT,
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  tax_amount INTEGER NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  amount_paid INTEGER NOT NULL DEFAULT 0,
  balance_due INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  payment_terms TEXT DEFAULT 'Net 30',
  notes TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  gst_treatment TEXT,
  gstin TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_owner_number ON invoices(owner_sub, invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_owner_status ON invoices(owner_sub, status, due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_deal ON invoices(owner_sub, deal_id);
CREATE INDEX IF NOT EXISTS idx_invoices_company ON invoices(owner_sub, company_id);

-- 2. Invoice Line Items
CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  product_id TEXT,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);

-- 3. Payments & Receipts
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  payment_number TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  company_id TEXT,
  contact_id TEXT,
  customer_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  reference_number TEXT,
  payment_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  notes TEXT,
  receipt_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_owner_number ON payments(owner_sub, payment_number);
CREATE INDEX IF NOT EXISTS idx_payments_owner_date ON payments(owner_sub, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);

-- 4. Sales Order Items (for line item tracking on orders)
CREATE TABLE IF NOT EXISTS sales_order_items (
  id TEXT PRIMARY KEY,
  sales_order_id TEXT NOT NULL,
  product_id TEXT,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sales_order_items_order ON sales_order_items(sales_order_id);

-- 5. Migration Execution Tracker
CREATE TABLE IF NOT EXISTS _migrations (
  name TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
