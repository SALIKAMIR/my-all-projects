-- 006_operations.sql : sites, daily progress, labour, contractors, equipment

CREATE TABLE IF NOT EXISTS sites (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  location text,
  latitude numeric(10, 6),
  longitude numeric(10, 6),
  supervisor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sites_project_idx ON sites (project_id);

CREATE TABLE IF NOT EXISTS contractors (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  trade text,
  contact_name text,
  email text,
  phone text,
  address text,
  license_number text,
  payment_terms text,
  rating numeric(3, 2),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS contractors_company_idx ON contractors (company_id, status);

CREATE TABLE IF NOT EXISTS work_orders (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  contractor_id uuid NOT NULL REFERENCES contractors(id) ON DELETE CASCADE,
  number text NOT NULL,
  scope text,
  value numeric(16, 2) NOT NULL DEFAULT 0,
  start_date date,
  end_date date,
  progress numeric(5, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'issued'
    CHECK (status IN ('draft', 'issued', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS work_orders_project_idx ON work_orders (project_id, contractor_id);

CREATE TABLE IF NOT EXISTS daily_progress_reports (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  report_date date NOT NULL,
  weather text,
  temperature_c numeric(5, 1),
  workforce_count integer NOT NULL DEFAULT 0,
  work_completed text,
  work_in_progress text,
  delays text,
  issues text,
  engineer_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('draft', 'submitted', 'verified', 'rejected')),
  supervisor_verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  client_uuid text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS dpr_client_uuid_unique ON daily_progress_reports (company_id, client_uuid);
CREATE INDEX IF NOT EXISTS dpr_project_idx ON daily_progress_reports (project_id, report_date DESC);

CREATE TABLE IF NOT EXISTS dpr_labour_entries (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dpr_id uuid NOT NULL REFERENCES daily_progress_reports(id) ON DELETE CASCADE,
  worker_category text NOT NULL,
  count integer NOT NULL DEFAULT 0,
  hours numeric(5, 2) NOT NULL DEFAULT 8
);

CREATE TABLE IF NOT EXISTS dpr_material_entries (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dpr_id uuid NOT NULL REFERENCES daily_progress_reports(id) ON DELETE CASCADE,
  item_id uuid REFERENCES material_items(id) ON DELETE SET NULL,
  description text,
  quantity numeric(14, 3) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'no'
);

CREATE TABLE IF NOT EXISTS dpr_equipment_entries (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dpr_id uuid NOT NULL REFERENCES daily_progress_reports(id) ON DELETE CASCADE,
  equipment_id uuid,
  description text,
  hours numeric(8, 2) NOT NULL DEFAULT 0,
  fuel_litres numeric(10, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS site_diaries (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  weather text,
  entry text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_diaries_project_idx ON site_diaries (project_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS site_instructions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number text NOT NULL,
  subject text NOT NULL,
  description text,
  issued_by uuid REFERENCES users(id) ON DELETE SET NULL,
  issued_at date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'acknowledged', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS labour_workers (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text,
  full_name text NOT NULL,
  skill text NOT NULL DEFAULT 'general',
  contractor_id uuid REFERENCES contractors(id) ON DELETE SET NULL,
  daily_rate numeric(12, 2) NOT NULL DEFAULT 0,
  phone text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'left')),
  joined_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS labour_workers_company_idx ON labour_workers (company_id, status);

CREATE TABLE IF NOT EXISTS attendance (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES labour_workers(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  status text NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'half_day', 'leave')),
  hours numeric(5, 2) NOT NULL DEFAULT 8,
  overtime_hours numeric(5, 2) NOT NULL DEFAULT 0,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS attendance_unique ON attendance (worker_id, work_date, project_id);

CREATE TABLE IF NOT EXISTS equipment (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'other',
  model text,
  ownership text NOT NULL DEFAULT 'owned' CHECK (ownership IN ('owned', 'rented', 'leased')),
  hourly_rate numeric(12, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'in_use', 'maintenance', 'breakdown', 'retired')),
  purchase_date date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS equipment_code_unique ON equipment (company_id, code);

CREATE TABLE IF NOT EXISTS equipment_assignments (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  equipment_id uuid NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  operator_name text,
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS equipment_assignments_project_idx ON equipment_assignments (project_id, equipment_id);

CREATE TABLE IF NOT EXISTS equipment_usage_logs (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  equipment_id uuid NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  usage_date date NOT NULL DEFAULT CURRENT_DATE,
  hours numeric(8, 2) NOT NULL DEFAULT 0,
  fuel_litres numeric(10, 2) NOT NULL DEFAULT 0,
  cost numeric(14, 2) NOT NULL DEFAULT 0,
  note text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS equipment_usage_project_idx ON equipment_usage_logs (project_id, usage_date DESC);

CREATE TABLE IF NOT EXISTS maintenance_records (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  equipment_id uuid NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'preventive' CHECK (type IN ('preventive', 'corrective', 'inspection', 'breakdown')),
  performed_on date NOT NULL DEFAULT CURRENT_DATE,
  description text,
  cost numeric(14, 2) NOT NULL DEFAULT 0,
  next_due_date date,
  performed_by text,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('scheduled', 'in_progress', 'completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS maintenance_equipment_idx ON maintenance_records (equipment_id, performed_on DESC);
