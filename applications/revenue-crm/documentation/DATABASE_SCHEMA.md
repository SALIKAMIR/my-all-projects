# ESSENZIAT REVENUE OS — Database Schema Reference

The database runs on Cloudflare D1 (SQLite) with strict parameterized bindings, composite indexing, and versioned migrations.

---

## 1. Schema Tables Directory

| Table Name | Domain | Description |
| :--- | :--- | :--- |
| `workspaces` | Multi-Tenant | Tenant workspace metadata and initial seed tracking |
| `companies` | Accounts | Client accounts, annual revenue, domain, and status |
| `contacts` | People | Individual stakeholders, emails, phones, and activity timestamps |
| `leads` | Inbound | Inbound prospective leads, qualification status, and conversion links |
| `deals` | Pipeline | Commercial opportunities, stage progression, and valuations |
| `deal_stage_history` | Pipeline | Complete audit trail of stage transitions and timing |
| `pipelines` | Pipeline | Multi-pipeline configurations |
| `pipeline_stages` | Pipeline | Pipeline stage definitions and default win probabilities |
| `products` | CPQ & Catalog | SKU catalog, pricing models, categories, and tax rates |
| `quotations` | CPQ & Commerce | Commercial quotes, validity periods, customer terms |
| `quotation_items` | CPQ & Commerce | Itemized line items for commercial quotations |
| `proposals` | CPQ & Commerce | Statements of work, enterprise deliverables, and scopes |
| `sales_orders` | Sales & Billing | Booked customer orders, fulfillment states, and payment statuses |
| `sales_order_items` | Sales & Billing | Itemized lines for booked sales orders |
| `invoices` | Financial Ledger | Tax invoices, payment terms, due dates, and balances due |
| `invoice_items` | Financial Ledger | Itemized invoice lines with quantity, unit price, and tax rate |
| `payments` | Financial Ledger | Payment receipts, settlement tranches, and payment methods |
| `tasks` | Productivity | Action items, due dates, and linked records |
| `activities` | Productivity | Historical timeline log (calls, emails, meetings, notes) |
| `team_members` | Organization | Sales representatives, roles, and target allocations |
| `sales_targets` | Organization | Quota targets and won revenue performance |
| `automation_rules` | Workflow | Event triggers and automated action execution |
| `automation_logs` | Workflow | Audit logs for executed workflow rules |
| `notifications` | System | Alerts and notifications (using corrected `body` column) |
| `audit_logs` | Security | Comprehensive immutable audit trail of mutations |
| `files` | Storage | R2 metadata and ownership references |
| `_migrations` | Migrations | Migration execution tracking registry |

---

## 2. Core Entities Schema

### `invoices`
```sql
CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  sales_order_id TEXT,
  deal_id TEXT,
  company_id TEXT,
  contact_id TEXT,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  billing_address TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  balance_due REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft', -- 'draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  payment_terms TEXT DEFAULT 'Net 30',
  notes TEXT,
  currency TEXT DEFAULT 'USD',
  gst_treatment TEXT,
  gstin TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX idx_invoices_owner_number ON invoices(owner_sub, invoice_number);
CREATE INDEX idx_invoices_owner_status ON invoices(owner_sub, status);
CREATE INDEX idx_invoices_owner_due_date ON invoices(owner_sub, due_date);
```

### `invoice_items`
```sql
CREATE TABLE invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  product_id TEXT,
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0,
  discount_percent REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);
CREATE INDEX idx_invoice_items_invoice_id ON invoice_items(invoice_id);
```

### `payments`
```sql
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  payment_number TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  sales_order_id TEXT,
  company_id TEXT,
  customer_name TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer', -- 'credit_card', 'bank_transfer', 'ach', 'check', 'cash', 'stripe'
  reference_number TEXT,
  payment_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed', -- 'completed', 'pending', 'refunded', 'failed'
  notes TEXT,
  receipt_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX idx_payments_owner_number ON payments(owner_sub, payment_number);
CREATE INDEX idx_payments_owner_invoice ON payments(owner_sub, invoice_id);
CREATE INDEX idx_payments_owner_date ON payments(owner_sub, payment_date);
```

### `leads`
```sql
CREATE TABLE leads (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  company TEXT,
  title TEXT,
  value REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'website',
  status TEXT NOT NULL DEFAULT 'new', -- 'new', 'contacted', 'qualified', 'nurturing', 'converted', 'lost'
  priority TEXT NOT NULL DEFAULT 'medium', -- 'low', 'medium', 'high'
  notes TEXT,
  contact_id TEXT,
  deal_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
  FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL
);
CREATE INDEX idx_leads_owner_status ON leads(owner_sub, status);
CREATE INDEX idx_leads_owner_priority ON leads(owner_sub, priority);
```

### `deals` & `deal_stage_history`
```sql
CREATE TABLE deals (
  id TEXT PRIMARY KEY,
  owner_sub TEXT NOT NULL,
  title TEXT NOT NULL,
  value REAL NOT NULL DEFAULT 0,
  stage TEXT NOT NULL DEFAULT 'lead',
  pipeline_id TEXT,
  company_id TEXT,
  contact_id TEXT,
  assigned_to TEXT,
  close_date TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL,
  FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL
);
CREATE INDEX idx_deals_owner_stage ON deals(owner_sub, stage);

CREATE TABLE deal_stage_history (
  id TEXT PRIMARY KEY,
  deal_id TEXT NOT NULL,
  owner_sub TEXT NOT NULL,
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  changed_at INTEGER NOT NULL,
  duration_seconds INTEGER,
  changed_by TEXT,
  FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE
);
CREATE INDEX idx_deal_stage_history_deal ON deal_stage_history(deal_id);
```

---

## 3. Migration Runner Verification

The platform maintains an internal migration tracker table `_migrations`:
```sql
CREATE TABLE IF NOT EXISTS _migrations (
  name TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);
```
Every migration script in `migrations/*.sql` is recorded. The runner checks `SELECT name FROM _migrations` and executes unapplied migrations inside an atomic transaction, ensuring idempotency and cross-deployment consistency.
