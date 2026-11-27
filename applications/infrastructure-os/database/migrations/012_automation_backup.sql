-- Background automation, deduplicated execution and restore bookkeeping.

ALTER TABLE automation_rules
  ADD COLUMN IF NOT EXISTS last_run_at timestamptz;
ALTER TABLE automation_rules
  ADD COLUMN IF NOT EXISTS cooldown_minutes integer NOT NULL DEFAULT 1440;

ALTER TABLE automation_executions
  ADD COLUMN IF NOT EXISTS dedupe_key text;
CREATE UNIQUE INDEX IF NOT EXISTS automation_executions_dedupe_unique
  ON automation_executions (rule_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS restore_runs (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  source_file text,
  checksum text,
  tables_restored integer NOT NULL DEFAULT 0,
  rows_restored integer NOT NULL DEFAULT 0,
  rows_skipped integer NOT NULL DEFAULT 0,
  warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS restore_runs_company_idx ON restore_runs (company_id, created_at DESC);
