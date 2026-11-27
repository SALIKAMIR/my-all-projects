-- Cross-module links introduced in the integration pass.

ALTER TABLE daily_progress_reports
  ADD COLUMN IF NOT EXISTS task_id uuid REFERENCES project_tasks(id) ON DELETE SET NULL;
ALTER TABLE daily_progress_reports
  ADD COLUMN IF NOT EXISTS progress_percent numeric(5, 2)
  CHECK (progress_percent IS NULL OR (progress_percent >= 0 AND progress_percent <= 100));
CREATE INDEX IF NOT EXISTS dpr_task_idx ON daily_progress_reports (task_id);

ALTER TABLE purchase_requisitions
  ADD COLUMN IF NOT EXISTS boq_id uuid REFERENCES boqs(id) ON DELETE SET NULL;
ALTER TABLE purchase_requisition_lines
  ADD COLUMN IF NOT EXISTS boq_item_id uuid REFERENCES boq_items(id) ON DELETE SET NULL;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS idempotency_key text;
CREATE UNIQUE INDEX IF NOT EXISTS payments_idempotency_unique
  ON payments (company_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Link documents and RFIs to the record they support, where provided.
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS linked_entity_type text;
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS linked_entity_id uuid;
CREATE INDEX IF NOT EXISTS documents_linked_idx ON documents (linked_entity_type, linked_entity_id);
