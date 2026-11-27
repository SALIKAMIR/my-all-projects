-- 014_layer_properties.sql
-- Additive: richer, persistent CAD layer properties and model synchronization state.
-- No existing column, row or drawing is modified destructively.

ALTER TABLE drawing_layers ADD COLUMN IF NOT EXISTS line_type text NOT NULL DEFAULT 'solid';
ALTER TABLE drawing_layers ADD COLUMN IF NOT EXISTS transparency numeric(4, 3) NOT NULL DEFAULT 0;
ALTER TABLE drawing_layers ADD COLUMN IF NOT EXISTS discipline text NOT NULL DEFAULT 'architectural';
ALTER TABLE drawing_layers ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;

-- Explicit one-way drawing → model synchronization state.
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS model_synced_at timestamptz;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS model_synced_revision text;
ALTER TABLE drawings ADD COLUMN IF NOT EXISTS model_sync_hash text;

-- Stable link from a persisted drawing object to its model element.
ALTER TABLE model_elements ADD COLUMN IF NOT EXISTS source_element_id text;
ALTER TABLE model_elements ADD COLUMN IF NOT EXISTS in_source boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS model_elements_source_idx
  ON model_elements(drawing_id, source_element_id) WHERE source_element_id IS NOT NULL;

-- Clash records keep a stable key so repeat detection updates instead of duplicating.
ALTER TABLE clashes ADD COLUMN IF NOT EXISTS clash_key text;
ALTER TABLE clashes ADD COLUMN IF NOT EXISTS kind text;
ALTER TABLE clashes ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE clashes ADD COLUMN IF NOT EXISTS drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS clashes_project_key_idx ON clashes(project_id, clash_key) WHERE clash_key IS NOT NULL;

-- Quantity snapshots: a calculation batch is identified so reviewed rows survive re-extraction.
ALTER TABLE quantities ADD COLUMN IF NOT EXISTS element_key text;
ALTER TABLE quantities ADD COLUMN IF NOT EXISTS batch_id uuid;
ALTER TABLE quantities ADD COLUMN IF NOT EXISTS display_unit text NOT NULL DEFAULT 'm';
CREATE INDEX IF NOT EXISTS quantities_element_idx ON quantities(drawing_id, element_key);
