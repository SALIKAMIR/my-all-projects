-- Date-specific pricing overrides, minimum-stay rules and blackout dates.
-- A NULL room_type_id applies the change to every room type.
CREATE TABLE IF NOT EXISTS rate_calendar (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  room_type_id TEXT REFERENCES room_types(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  adjustment REAL NOT NULL DEFAULT 0,
  min_nights INTEGER,
  closed INTEGER NOT NULL DEFAULT 0,
  label TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_rate_calendar_unique
  ON rate_calendar(property_id, IFNULL(room_type_id, ''), date);
CREATE INDEX IF NOT EXISTS idx_rate_calendar_date ON rate_calendar(date);
