-- 013_engineering_core.sql

-- Model elements: persistent BIM-style elements linked to a drawing, building and floor.
CREATE TABLE IF NOT EXISTS model_elements (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  floor_id uuid REFERENCES building_floors(id) ON DELETE SET NULL,
  drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL,
  layer_id uuid REFERENCES drawing_layers(id) ON DELETE SET NULL,
  type text NOT NULL,
  name text,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','approved','rejected','superseded')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS model_elements_drawing_idx ON model_elements(drawing_id);
CREATE INDEX IF NOT EXISTS model_elements_floor_idx ON model_elements(floor_id);
CREATE INDEX IF NOT EXISTS model_elements_building_idx ON model_elements(building_id);

-- Element classification / BIM properties.
CREATE TABLE IF NOT EXISTS element_classes (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'element',
  description text,
  UNIQUE(company_id, code)
);
CREATE INDEX IF NOT EXISTS element_classes_company_idx ON element_classes(company_id);

CREATE TABLE IF NOT EXISTS model_element_properties (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  element_id uuid NOT NULL REFERENCES model_elements(id) ON DELETE CASCADE,
  classification_id uuid REFERENCES element_classes(id) ON DELETE SET NULL,
  material_id uuid, -- future FK to a material table
  width_mm numeric(12,3),
  depth_mm numeric(12,3),
  height_mm numeric(12,3),
  thickness_mm numeric(12,3),
  sill_height_mm numeric(12,3),
  position_mm numeric(12,3),
  length_mm numeric(12,3),
  volume_mm3 numeric(18,3),
  area_mm2 numeric(18,3),
  perimeter_mm numeric(18,3),
  count integer,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(element_id, classification_id)
);
CREATE INDEX IF NOT EXISTS model_element_properties_element_idx ON model_element_properties(element_id);

-- Saved materials (internal, not IFC). Lightweight, extensible.
CREATE TABLE IF NOT EXISTS materials (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'generic',
  color text NOT NULL DEFAULT '#d8dde4',
  opacity numeric(4,3) NOT NULL DEFAULT 1,
  roughness numeric(4,3) NOT NULL DEFAULT 0.8,
  metalness numeric(4,3) NOT NULL DEFAULT 0.05,
  description text,
  UNIQUE(company_id, code)
);
CREATE INDEX IF NOT EXISTS materials_company_idx ON materials(company_id);

-- Model revisions: immutable snapshots of model_elements + properties for a drawing/model.
CREATE TABLE IF NOT EXISTS model_revisions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL,
  code text NOT NULL,
  description text,
  elements jsonb NOT NULL DEFAULT '[]'::jsonb,
  element_properties jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS model_revisions_drawing_idx ON model_revisions(drawing_id, created_at DESC);

-- Stored reusable engineering components (native, not manufacturer catalogue).
CREATE TABLE IF NOT EXISTS engineering_components (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'general',
  name text NOT NULL,
  code text NOT NULL,
  description text,
  geometry jsonb NOT NULL DEFAULT '{}'::jsonb,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  thumbnail text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, code)
);
CREATE INDEX IF NOT EXISTS engineering_components_company_idx ON engineering_components(company_id, category);

-- Clash detection records.
CREATE TABLE IF NOT EXISTS clashes (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  floor_id uuid REFERENCES building_floors(id) ON DELETE SET NULL,
  type text NOT NULL DEFAULT 'intersection',
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','suppressed')),
  element_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  location_mm jsonb,
  clearance_mm numeric(12,3),
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  detected_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS clashes_project_idx ON clashes(project_id);
CREATE INDEX IF NOT EXISTS clashes_status_idx ON clashes(status);
CREATE INDEX IF NOT EXISTS clashes_floor_idx ON clashes(floor_id);

-- Drawing-to-model synchronization linkage (explicit, non-destructive).
CREATE TABLE IF NOT EXISTS drawing_model_links (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  drawing_id uuid NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  model_id uuid NOT NULL REFERENCES model_elements(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'source' CHECK (role IN ('source','reference','derived')),
  synced_revision text,
  last_synced_at timestamptz,
  notes text,
  UNIQUE(drawing_id, model_id)
);
CREATE INDEX IF NOT EXISTS drawing_model_links_drawing_idx ON drawing_model_links(drawing_id);

-- Geometry-derived quantity ledger: calculated quantities with traceable source.
CREATE TABLE IF NOT EXISTS quantities (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  floor_id uuid REFERENCES building_floors(id) ON DELETE SET NULL,
  drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL,
  model_element_id uuid REFERENCES model_elements(id) ON DELETE SET NULL,
  source_geometry_id uuid,
  kind text NOT NULL CHECK (kind IN ('wall_length','wall_surface_area','wall_volume','room_area','room_perimeter',
                                    'slab_area','slab_volume','column_count','column_volume',
                                    'door_count','window_count','beam_length','beam_volume','generic_length','generic_area','generic_volume','count')),
  label text NOT NULL,
  value numeric(18,4) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'mm',
  precision integer NOT NULL DEFAULT 3,
  status text NOT NULL DEFAULT 'calculated' CHECK (status IN ('calculated','estimated','unavailable','reviewed')),
  calculation_ts timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS quantities_project_idx ON quantities(project_id);
CREATE INDEX IF NOT EXISTS quantities_drawing_idx ON quantities(drawing_id);
CREATE INDEX IF NOT EXISTS quantities_floor_idx ON quantities(floor_id);

-- Ensure audit_logs exists (it should, but be defensive).
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY,
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  summary text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_company_idx ON audit_logs(company_id);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs(entity_type, entity_id);
