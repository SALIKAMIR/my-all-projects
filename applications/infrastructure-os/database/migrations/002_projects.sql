-- 002_projects.sql

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  description text,
  client_name text,
  project_type text NOT NULL DEFAULT 'building',
  site_address text,
  city text,
  country text,
  latitude numeric(10, 6),
  longitude numeric(10, 6),
  start_date date,
  planned_end_date date,
  actual_end_date date,
  contract_value numeric(16, 2) NOT NULL DEFAULT 0,
  approved_budget numeric(16, 2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'AED',
  status text NOT NULL DEFAULT 'planning'
    CHECK (status IN ('planning', 'active', 'on_hold', 'delayed', 'completed', 'cancelled', 'archived')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  health text NOT NULL DEFAULT 'not_assessed'
    CHECK (health IN ('not_assessed', 'on_track', 'at_risk', 'critical')),
  manager_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS projects_company_code_unique ON projects (company_id, code);
CREATE INDEX IF NOT EXISTS projects_company_idx ON projects (company_id, status);

CREATE TABLE IF NOT EXISTS project_memberships (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_role text NOT NULL DEFAULT 'member',
  role_id uuid REFERENCES roles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS project_memberships_unique ON project_memberships (project_id, user_id);

CREATE TABLE IF NOT EXISTS project_phases (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  sequence integer NOT NULL DEFAULT 1,
  start_date date,
  end_date date,
  progress numeric(5, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'active', 'completed', 'on_hold')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_phases_project_idx ON project_phases (project_id);

CREATE TABLE IF NOT EXISTS project_milestones (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  due_date date NOT NULL,
  completed_at date,
  amount numeric(16, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed', 'missed', 'waived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_milestones_project_idx ON project_milestones (project_id, due_date);

CREATE TABLE IF NOT EXISTS project_tasks (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase_id uuid REFERENCES project_phases(id) ON DELETE SET NULL,
  parent_task_id uuid REFERENCES project_tasks(id) ON DELETE CASCADE,
  wbs_code text,
  name text NOT NULL,
  description text,
  start_date date NOT NULL,
  end_date date NOT NULL,
  duration_days integer NOT NULL DEFAULT 1,
  progress numeric(5, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'planned'
    CHECK (status IN ('planned', 'in_progress', 'blocked', 'completed', 'cancelled')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  assignee_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  contractor_id uuid,
  resource_id uuid,
  is_milestone boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  baseline_start date,
  baseline_end date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS project_tasks_project_idx ON project_tasks (project_id, sort_order);
CREATE INDEX IF NOT EXISTS project_tasks_parent_idx ON project_tasks (parent_task_id);

CREATE TABLE IF NOT EXISTS task_dependencies (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  predecessor_id uuid NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  successor_id uuid NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'FS' CHECK (type IN ('FS', 'SS', 'FF', 'SF')),
  lag_days integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (predecessor_id <> successor_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS task_dependencies_unique
  ON task_dependencies (predecessor_id, successor_id, type);
CREATE INDEX IF NOT EXISTS task_dependencies_project_idx ON task_dependencies (project_id);

CREATE TABLE IF NOT EXISTS project_baselines (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  snapshot jsonb NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_calendars (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Standard',
  working_days jsonb NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  holidays jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS project_resources (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'labour' CHECK (type IN ('labour', 'equipment', 'material', 'subcontract', 'other')),
  unit text NOT NULL DEFAULT 'unit',
  capacity numeric(12, 2) NOT NULL DEFAULT 1,
  cost_rate numeric(14, 2) NOT NULL DEFAULT 0,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  equipment_id uuid,
  contractor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_resources_project_idx ON project_resources (project_id);

CREATE TABLE IF NOT EXISTS project_risks (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  probability text NOT NULL DEFAULT 'medium' CHECK (probability IN ('low', 'medium', 'high')),
  impact text NOT NULL DEFAULT 'medium' CHECK (impact IN ('low', 'medium', 'high')),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'mitigating', 'closed', 'realised')),
  owner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  mitigation text,
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_risks_project_idx ON project_risks (project_id, status);

CREATE TABLE IF NOT EXISTS project_issues (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assignee_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date date,
  resolved_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_issues_project_idx ON project_issues (project_id, status);
