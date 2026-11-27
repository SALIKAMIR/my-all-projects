-- 021_india_compliance.sql
-- Project-wise statutory compliance register for India.
--
-- This is a tracking register, not a statutory approval: each row records a
-- requirement, the authority, the statutory basis, dates, evidence and the
-- person responsible. Modeler checks remain geometric screening, not approval.

CREATE TABLE IF NOT EXISTS project_compliance_items (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  item text NOT NULL,
  category text NOT NULL DEFAULT 'Building permit',
  gate text NOT NULL DEFAULT 'Pre-construction'
    CHECK (gate IN ('Pre-construction', 'Pre-occupancy', 'Operations')),
  authority text,
  statute text,
  status text NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'submitted', 'approved', 'rejected', 'not_applicable')),
  application_no text,
  owner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date date,
  submitted_on date,
  approved_on date,
  valid_until date,
  fee numeric(14, 2) NOT NULL DEFAULT 0,
  evidence text,
  blocking boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_compliance_items_project_idx
  ON project_compliance_items (project_id, status, due_date);

CREATE INDEX IF NOT EXISTS project_compliance_items_gate_idx
  ON project_compliance_items (project_id, gate, blocking);
