-- 004_commercial.sql : cost control, BOQ, estimates, contracts, finance

CREATE TABLE IF NOT EXISTS cost_codes (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  category text,
  parent_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cost_codes_project_idx ON cost_codes (project_id);

CREATE TABLE IF NOT EXISTS budgets (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  cost_code_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  name text NOT NULL,
  period text,
  amount numeric(16, 2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS budgets_project_idx ON budgets (project_id);

CREATE TABLE IF NOT EXISTS boqs (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  currency text NOT NULL DEFAULT 'AED',
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'revised', 'archived')),
  revision text NOT NULL DEFAULT 'A',
  tax_percent numeric(6, 3) NOT NULL DEFAULT 5,
  totals jsonb NOT NULL DEFAULT '{}'::jsonb,
  approved_at timestamptz,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE INDEX IF NOT EXISTS boqs_project_idx ON boqs (project_id, status);

CREATE TABLE IF NOT EXISTS boq_items (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  boq_id uuid NOT NULL REFERENCES boqs(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES boq_items(id) ON DELETE CASCADE,
  item_no text,
  description text NOT NULL,
  category text,
  unit text NOT NULL DEFAULT 'm2',
  length numeric(14, 4),
  width numeric(14, 4),
  height numeric(14, 4),
  quantity numeric(16, 4) NOT NULL DEFAULT 0,
  rate numeric(16, 4) NOT NULL DEFAULT 0,
  amount numeric(18, 4) NOT NULL DEFAULT 0,
  tax_percent numeric(6, 3) NOT NULL DEFAULT 0,
  total numeric(18, 4) NOT NULL DEFAULT 0,
  cost_code_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  formula text,
  measurement_id uuid REFERENCES measurements(id) ON DELETE SET NULL,
  is_group boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS boq_items_boq_idx ON boq_items (boq_id, sort_order);

CREATE TABLE IF NOT EXISTS estimates (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  boq_id uuid REFERENCES boqs(id) ON DELETE SET NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'revised', 'archived')),
  revision text NOT NULL DEFAULT 'A',
  total numeric(18, 2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS estimates_project_idx ON estimates (project_id);

CREATE TABLE IF NOT EXISTS estimate_revisions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  estimate_id uuid NOT NULL REFERENCES estimates(id) ON DELETE CASCADE,
  revision text NOT NULL,
  total numeric(18, 2) NOT NULL DEFAULT 0,
  snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contracts (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number text NOT NULL,
  title text NOT NULL,
  type text NOT NULL DEFAULT 'main' CHECK (type IN ('main', 'subcontract', 'consultancy', 'supply', 'service')),
  counterparty text NOT NULL,
  value numeric(16, 2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'AED',
  start_date date,
  end_date date,
  retention_percent numeric(6, 3) NOT NULL DEFAULT 0,
  advance_amount numeric(16, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'completed', 'terminated', 'expired')),
  terms text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS contracts_number_unique ON contracts (project_id, number);

CREATE TABLE IF NOT EXISTS variation_orders (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  number text NOT NULL,
  title text NOT NULL,
  description text,
  amount numeric(16, 2) NOT NULL DEFAULT 0,
  time_impact_days integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'cancelled')),
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS variation_orders_project_idx ON variation_orders (project_id);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  cost_code_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  description text NOT NULL,
  vendor text,
  amount numeric(16, 2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'AED',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'paid')),
  attachment_id uuid REFERENCES attachments(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_project_idx ON expenses (project_id, expense_date DESC);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('receivable', 'payable')),
  number text NOT NULL,
  counterparty text NOT NULL,
  contract_id uuid REFERENCES contracts(id) ON DELETE SET NULL,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  amount numeric(16, 2) NOT NULL DEFAULT 0,
  tax_amount numeric(16, 2) NOT NULL DEFAULT 0,
  retention_percent numeric(6, 3) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'partially_paid', 'paid', 'overdue', 'cancelled')),
  amount_paid numeric(16, 2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS invoices_number_unique ON invoices (company_id, direction, number);
CREATE INDEX IF NOT EXISTS invoices_project_idx ON invoices (project_id, status);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(14, 3) NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT 'item',
  rate numeric(16, 4) NOT NULL DEFAULT 0,
  amount numeric(18, 4) NOT NULL DEFAULT 0,
  cost_code_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS invoice_lines_invoice_idx ON invoice_lines (invoice_id, sort_order);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount numeric(16, 2) NOT NULL,
  method text NOT NULL DEFAULT 'bank_transfer',
  reference text,
  paid_at date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reversed_at timestamptz,
  reversal_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_invoice_idx ON payments (invoice_id);
