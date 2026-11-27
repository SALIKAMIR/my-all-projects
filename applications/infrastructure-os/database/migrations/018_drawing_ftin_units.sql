-- Allow feet-and-inches as a first-class drawing display unit.
-- Internal geometry remains stored in millimetres, so this only widens the
-- accepted display-unit list; no existing rows or values are rewritten.
ALTER TABLE drawings DROP CONSTRAINT IF EXISTS drawings_units_check;
ALTER TABLE drawings
  ADD CONSTRAINT drawings_units_check CHECK (units IN ('mm', 'cm', 'm', 'ft', 'in', 'ftin'));
