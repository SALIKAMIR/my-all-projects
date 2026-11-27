-- 007_quality_safety.sql

CREATE TABLE IF NOT EXISTS inspection_templates (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  discipline text NOT NULL DEFAULT 'civil',
  description text,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  requires_professional_validation boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inspections (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  template_id uuid REFERENCES inspection_templates(id) ON DELETE SET NULL,
  number text NOT NULL,
  title text NOT NULL,
  location text,
  scheduled_date date,
  inspector_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'scheduled', 'in_progress', 'completed', 'cancelled')),
  result text CHECK (result IN ('pass', 'fail', 'conditional')),
  notes text,
  completed_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inspections_project_idx ON inspections (project_id, status);

CREATE TABLE IF NOT EXISTS inspection_results (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  inspection_id uuid NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  checklist_item text NOT NULL,
  category text,
  result text NOT NULL DEFAULT 'pending'
    CHECK (result IN ('pending', 'pass', 'fail', 'na', 'conditional')),
  comment text,
  attachment_id uuid REFERENCES attachments(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS inspection_results_inspection_idx ON inspection_results (inspection_id);

CREATE TABLE IF NOT EXISTS non_conformance_reports (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  inspection_id uuid REFERENCES inspections(id) ON DELETE SET NULL,
  number text NOT NULL,
  title text NOT NULL,
  description text,
  severity text NOT NULL DEFAULT 'major' CHECK (severity IN ('minor', 'major', 'critical')),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'action_required', 'verification', 'closed', 'void')),
  raised_by uuid REFERENCES users(id) ON DELETE SET NULL,
  raised_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ncr_project_idx ON non_conformance_reports (project_id, status);

CREATE TABLE IF NOT EXISTS corrective_actions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  ncr_id uuid REFERENCES non_conformance_reports(id) ON DELETE CASCADE,
  description text NOT NULL,
  assignee_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date date,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'completed', 'verified', 'rejected')),
  completed_at timestamptz,
  verification_notes text,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS safety_records (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'observation'
    CHECK (type IN ('observation', 'toolbox_talk', 'audit', 'training', 'inspection')),
  record_date date NOT NULL DEFAULT CURRENT_DATE,
  description text NOT NULL,
  severity text NOT NULL DEFAULT 'low' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  action text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  reported_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS safety_records_project_idx ON safety_records (project_id, record_date DESC);

CREATE TABLE IF NOT EXISTS incident_reports (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  incident_date date NOT NULL DEFAULT CURRENT_DATE,
  incident_time text,
  location text,
  type text NOT NULL DEFAULT 'near_miss'
    CHECK (type IN ('near_miss', 'first_aid', 'medical_treatment', 'lost_time', 'property_damage', 'environmental')),
  severity text NOT NULL DEFAULT 'minor' CHECK (severity IN ('minor', 'moderate', 'major', 'fatal')),
  description text NOT NULL,
  persons_involved text,
  immediate_action text,
  root_cause text,
  lost_time_days integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'closed')),
  reported_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS incidents_project_idx ON incident_reports (project_id, incident_date DESC);
