-- 005_procurement.sql : suppliers, requisitions, POs, goods receipt, inventory ledger

CREATE TABLE IF NOT EXISTS material_items (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  unit text NOT NULL DEFAULT 'no',
  reorder_level numeric(14, 3) NOT NULL DEFAULT 0,
  unit_cost numeric(14, 4) NOT NULL DEFAULT 0,
  tax_percent numeric(6, 3) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS material_items_code_unique ON material_items (company_id, code);

CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  address text,
  category text,
  rating numeric(3, 2),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'blacklisted')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS suppliers_company_idx ON suppliers (company_id, status);

CREATE TABLE IF NOT EXISTS supplier_quotations (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  quotation_no text NOT NULL,
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date,
  total_amount numeric(16, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'shortlisted', 'accepted', 'rejected', 'expired')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_quotations_project_idx ON supplier_quotations (project_id, supplier_id);

CREATE TABLE IF NOT EXISTS supplier_quotation_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  quotation_id uuid NOT NULL REFERENCES supplier_quotations(id) ON DELETE CASCADE,
  item_id uuid REFERENCES material_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  unit text NOT NULL DEFAULT 'no',
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  rate numeric(16, 4) NOT NULL DEFAULT 0,
  amount numeric(18, 4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  name text NOT NULL,
  location text,
  type text NOT NULL DEFAULT 'site' CHECK (type IN ('site', 'central', 'transit')),
  custodian_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS warehouses_company_idx ON warehouses (company_id);

CREATE TABLE IF NOT EXISTS purchase_requisitions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number text NOT NULL,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  required_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'rejected', 'converted', 'cancelled')),
  justification text,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_requisitions_project_idx ON purchase_requisitions (project_id, status);

CREATE TABLE IF NOT EXISTS purchase_requisition_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  requisition_id uuid NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
  item_id uuid REFERENCES material_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  unit text NOT NULL DEFAULT 'no',
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  estimated_rate numeric(16, 4) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number text NOT NULL,
  supplier_id uuid NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  requisition_id uuid REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  expected_date date,
  currency text NOT NULL DEFAULT 'AED',
  subtotal numeric(16, 2) NOT NULL DEFAULT 0,
  tax_amount numeric(16, 2) NOT NULL DEFAULT 0,
  total numeric(16, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'sent', 'partially_received', 'received', 'closed', 'cancelled')),
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS purchase_orders_number_unique ON purchase_orders (company_id, number);
CREATE INDEX IF NOT EXISTS purchase_orders_project_idx ON purchase_orders (project_id, status);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  item_id uuid REFERENCES material_items(id) ON DELETE SET NULL,
  description text NOT NULL,
  unit text NOT NULL DEFAULT 'no',
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  rate numeric(16, 4) NOT NULL DEFAULT 0,
  amount numeric(18, 4) NOT NULL DEFAULT 0,
  quantity_received numeric(14, 3) NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS purchase_order_lines_po_idx ON purchase_order_lines (purchase_order_id, sort_order);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  number text NOT NULL,
  received_date date NOT NULL DEFAULT CURRENT_DATE,
  received_by uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'posted', 'reversed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS goods_receipts_number_unique ON goods_receipts (company_id, number);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  goods_receipt_id uuid NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  purchase_order_line_id uuid REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
  item_id uuid NOT NULL REFERENCES material_items(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  unit_cost numeric(16, 4) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  item_id uuid NOT NULL REFERENCES material_items(id) ON DELETE RESTRICT,
  type text NOT NULL
    CHECK (type IN ('receipt', 'issue', 'transfer_in', 'transfer_out', 'adjustment', 'consumption', 'reversal')),
  quantity numeric(14, 3) NOT NULL,
  unit_cost numeric(16, 4) NOT NULL DEFAULT 0,
  reference_type text,
  reference_id text,
  note text,
  reason text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reversed_by_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_transactions_item_idx ON stock_transactions (company_id, warehouse_id, item_id);
CREATE INDEX IF NOT EXISTS stock_transactions_ref_idx ON stock_transactions (reference_type, reference_id);

CREATE TABLE IF NOT EXISTS stock_balances (
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES material_items(id) ON DELETE CASCADE,
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  avg_cost numeric(16, 4) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (warehouse_id, item_id),
  CHECK (quantity >= 0)
);

CREATE TABLE IF NOT EXISTS material_transfers (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  from_warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  to_warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'received', 'cancelled')),
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  transfer_date date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_warehouse_id <> to_warehouse_id)
);

CREATE TABLE IF NOT EXISTS material_transfer_lines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  transfer_id uuid NOT NULL REFERENCES material_transfers(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES material_items(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS material_consumption (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  item_id uuid NOT NULL REFERENCES material_items(id) ON DELETE RESTRICT,
  quantity numeric(14, 3) NOT NULL,
  consumed_on date NOT NULL DEFAULT CURRENT_DATE,
  cost_code_id uuid REFERENCES cost_codes(id) ON DELETE SET NULL,
  dpr_id uuid,
  stock_transaction_id uuid REFERENCES stock_transactions(id) ON DELETE SET NULL,
  note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS material_consumption_project_idx ON material_consumption (project_id, consumed_on DESC);
