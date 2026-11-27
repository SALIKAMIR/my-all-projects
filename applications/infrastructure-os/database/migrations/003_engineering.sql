-- 003_engineering.sql

CREATE TABLE IF NOT EXISTS buildings (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  floors_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS buildings_project_idx ON buildings (project_id);

CREATE TABLE IF NOT EXISTS building_floors (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  building_id uuid NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  level integer NOT NULL DEFAULT 0,
  elevation_m numeric(8, 3) NOT NULL DEFAULT 0,
  height_m numeric(8, 3) NOT NULL DEFAULT 3,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS building_floors_building_idx ON building_floors (building_id, level);

CREATE TABLE IF NOT EXISTS buildings_rooms (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  floor_id uuid NOT NULL REFERENCES building_floors(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  number text,
  room_type text DEFAULT 'office',
  area_sqm numeric(12, 3) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drawings (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  floor_id uuid REFERENCES building_floors(id) ON DELETE SET NULL,
  number text NOT NULL,
  title text NOT NULL,
  discipline text NOT NULL DEFAULT 'architectural',
  category text NOT NULL DEFAULT 'general-arrangement',
  scale text NOT NULL DEFAULT '1:100',
  units text NOT NULL DEFAULT 'mm' CHECK (units IN ('mm', 'cm', 'm', 'ft', 'in')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_review', 'approved', 'rejected', 'superseded', 'archived')),
  revision text NOT NULL DEFAULT 'A',
  native_data jsonb NOT NULL DEFAULT '{"objects":[],"layers":[]}'::jsonb,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS drawings_number_unique ON drawings (project_id, number);
CREATE INDEX IF NOT EXISTS drawings_project_idx ON drawings (project_id, discipline);

CREATE TABLE IF NOT EXISTS drawing_versions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  drawing_id uuid NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  revision text NOT NULL,
  description text,
  data jsonb NOT NULL,
  layer_state jsonb NOT NULL DEFAULT '[]'::jsonb,
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected', 'superseded')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS drawing_versions_drawing_idx ON drawing_versions (drawing_id, created_at DESC);

CREATE TABLE IF NOT EXISTS drawing_layers (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  drawing_id uuid NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT '#9aa3ae',
  visible boolean NOT NULL DEFAULT true,
  locked boolean NOT NULL DEFAULT false,
  line_weight numeric(4, 2) NOT NULL DEFAULT 0.25,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS drawing_layers_drawing_idx ON drawing_layers (drawing_id, sort_order);

CREATE TABLE IF NOT EXISTS drawing_annotations (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  drawing_id uuid NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  version_id uuid REFERENCES drawing_versions(id) ON DELETE SET NULL,
  type text NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'note', 'dimension', 'cloud', 'arrow')),
  geometry jsonb NOT NULL DEFAULT '{}'::jsonb,
  text text,
  color text NOT NULL DEFAULT '#f59e0b',
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drawing_comments (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  drawing_id uuid NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  body text NOT NULL,
  x numeric(12, 3),
  y numeric(12, 3),
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS design_revisions (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  drawing_id uuid REFERENCES drawings(id) ON DELETE CASCADE,
  code text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'approved', 'superseded')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS measurements (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL,
  boq_item_id uuid,
  label text NOT NULL,
  kind text NOT NULL DEFAULT 'length' CHECK (kind IN ('length', 'area', 'volume', 'count')),
  value numeric(16, 4) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'm',
  geometry jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'drawing')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS measurements_project_idx ON measurements (project_id);
CREATE INDEX IF NOT EXISTS measurements_boq_item_idx ON measurements (boq_item_id);

CREATE TABLE IF NOT EXISTS model_references (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  drawing_id uuid REFERENCES drawings(id) ON DELETE SET NULL,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'three-d',
  storage_key text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
