-- Modeler documents for the fullscreen 3D/2D Building Studio.
-- One row holds both the 3D scene and the 2D sketch, so the two workspaces
-- always reopen together.
CREATE TABLE IF NOT EXISTS model_documents (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  name text NOT NULL,
  document jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS model_documents_company_idx
  ON model_documents (company_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS model_documents_project_idx
  ON model_documents (project_id)
  WHERE deleted_at IS NULL;
