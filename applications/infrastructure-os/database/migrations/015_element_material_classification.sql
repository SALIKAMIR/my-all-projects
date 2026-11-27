-- 015_element_material_classification.sql
-- Additive: material / classification links used by the BIM inspector and the
-- drawing → model synchronization snapshot. These live on model_elements so a
-- model revision can preserve them without joining the properties table.

ALTER TABLE model_elements ADD COLUMN IF NOT EXISTS material_id text;
ALTER TABLE model_elements ADD COLUMN IF NOT EXISTS classification_id uuid;

CREATE INDEX IF NOT EXISTS model_elements_material_idx ON model_elements(material_id);
