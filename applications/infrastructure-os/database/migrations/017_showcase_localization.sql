-- 017_showcase_localization.sql
-- Records which demonstration datasets have been restated, so the INR
-- restatement step is applied once and can never double-apply.

CREATE TABLE IF NOT EXISTS showcase_localization (
  company_id uuid PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  version text NOT NULL,
  method text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
