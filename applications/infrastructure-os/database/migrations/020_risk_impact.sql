-- 020_risk_impact.sql
-- Quantify schedule and cost exposure on the risk register so risks can be
-- linked to the programme and budget instead of being a qualitative list.

ALTER TABLE project_risks ADD COLUMN IF NOT EXISTS response_strategy text;
ALTER TABLE project_risks ADD COLUMN IF NOT EXISTS schedule_impact_days integer NOT NULL DEFAULT 0;
ALTER TABLE project_risks ADD COLUMN IF NOT EXISTS cost_impact numeric(16, 2) NOT NULL DEFAULT 0;
ALTER TABLE project_risks ADD COLUMN IF NOT EXISTS contingency numeric(16, 2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS project_risks_exposure_idx ON project_risks (project_id, severity, cost_impact);
