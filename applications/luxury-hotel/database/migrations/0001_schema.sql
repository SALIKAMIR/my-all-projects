-- ---------------------------------------------------------------------------
-- Organisation and property
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  legal_name TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  timezone TEXT NOT NULL DEFAULT 'Europe/Zurich',
  currency TEXT NOT NULL DEFAULT 'CHF',
  check_in_time TEXT NOT NULL DEFAULT '15:00',
  check_out_time TEXT NOT NULL DEFAULT '11:00',
  city_tax_per_adult_night REAL NOT NULL DEFAULT 4.5,
  tax_rate REAL NOT NULL DEFAULT 0.038,
  tax_note TEXT,
  settings_json TEXT,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS room_types (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  size_sqm INTEGER,
  max_adults INTEGER NOT NULL DEFAULT 2,
  max_children INTEGER NOT NULL DEFAULT 0,
  bed TEXT,
  base_rate REAL NOT NULL,
  images_json TEXT,
  amenities_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (property_id, slug)
);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  room_type_id TEXT NOT NULL REFERENCES room_types(id),
  number TEXT NOT NULL,
  floor INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'vacant' CHECK (status IN ('vacant', 'occupied', 'out_of_order')),
  housekeeping TEXT NOT NULL DEFAULT 'clean' CHECK (housekeeping IN ('clean', 'dirty', 'in_progress', 'inspected')),
  notes TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (property_id, number)
);

CREATE TABLE IF NOT EXISTS room_blocks (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  from_date TEXT NOT NULL,
  to_date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'maintenance' CHECK (kind IN ('maintenance', 'out_of_order', 'hold')),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released')),
  created_by TEXT,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Rates and offers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rate_plans (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  modifier REAL NOT NULL DEFAULT 1,
  min_nights INTEGER NOT NULL DEFAULT 1,
  cancellation_days INTEGER NOT NULL DEFAULT 7,
  refundable INTEGER NOT NULL DEFAULT 1,
  includes_breakfast INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (property_id, code)
);

CREATE TABLE IF NOT EXISTS offer_codes (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  free_every INTEGER NOT NULL DEFAULT 0,
  min_nights INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (property_id, code)
);

-- ---------------------------------------------------------------------------
-- Guests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  country TEXT,
  preferences_json TEXT,
  dietary TEXT,
  loyalty_tier TEXT NOT NULL DEFAULT 'none',
  notes TEXT,
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (property_id, email)
);

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reference TEXT NOT NULL UNIQUE,
  guest_id TEXT NOT NULL REFERENCES guests(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show')),
  source TEXT NOT NULL DEFAULT 'website' CHECK (source IN ('website', 'walk_in', 'phone', 'ota', 'partner')),
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  rate_plan_code TEXT NOT NULL DEFAULT 'FLEX',
  offer_code TEXT,
  room_total REAL NOT NULL DEFAULT 0,
  tax_total REAL NOT NULL DEFAULT 0,
  extras_total REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  balance_due REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'deposit', 'paid', 'refunded')),
  currency TEXT NOT NULL DEFAULT 'CHF',
  special_requests TEXT,
  arrival_time TEXT,
  cancellation_reason TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT,
  checked_in_at TEXT,
  checked_out_at TEXT,
  cancelled_at TEXT
);

CREATE TABLE IF NOT EXISTS reservation_rooms (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  room_type_id TEXT NOT NULL REFERENCES room_types(id),
  room_id TEXT REFERENCES rooms(id),
  rate_plan_code TEXT NOT NULL,
  nightly_rate REAL NOT NULL,
  nights INTEGER NOT NULL,
  line_total REAL NOT NULL
);

-- One row per physical room per night. The primary key is the double-booking
-- guard: two concurrent allocations of the same room/night cannot both commit.
CREATE TABLE IF NOT EXISTS reservation_nights (
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  night TEXT NOT NULL,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  PRIMARY KEY (room_id, night)
);

CREATE TABLE IF NOT EXISTS reservation_guests (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reservation_status_history (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  reservation_id TEXT,
  kind TEXT NOT NULL DEFAULT 'departure' CHECK (kind IN ('departure', 'stayover', 'deep', 'inspection')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'done', 'inspected')),
  assigned_to TEXT,
  notes TEXT,
  due_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_requests (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  room_id TEXT REFERENCES rooms(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'scheduled', 'in_progress', 'resolved')),
  assigned_to TEXT,
  cost REAL,
  reported_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'front_desk', 'reservation_manager', 'housekeeping_manager', 'housekeeping', 'maintenance', 'finance', 'restaurant', 'spa_manager')),
  department TEXT,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS staff_sessions (
  token TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_shifts (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  department TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Dining
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dining_tables (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  venue_id TEXT NOT NULL,
  label TEXT NOT NULL,
  seats INTEGER NOT NULL,
  area TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS dining_reservations (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reference TEXT NOT NULL UNIQUE,
  venue_id TEXT NOT NULL,
  table_id TEXT REFERENCES dining_tables(id),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  party INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show')),
  notes TEXT,
  reservation_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Spa and experiences
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS spa_treatments (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  name TEXT NOT NULL,
  category TEXT,
  minutes INTEGER NOT NULL,
  price REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS therapists (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  name TEXT NOT NULL,
  specialties TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS therapist_schedules (
  id TEXT PRIMARY KEY,
  therapist_id TEXT NOT NULL REFERENCES therapists(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS spa_appointments (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reference TEXT NOT NULL UNIQUE,
  treatment_id TEXT NOT NULL,
  treatment_name TEXT NOT NULL,
  therapist_id TEXT REFERENCES therapists(id),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled', 'no_show')),
  notes TEXT,
  reservation_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experiences (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  name TEXT NOT NULL,
  category TEXT,
  duration TEXT,
  price REAL NOT NULL,
  price_unit TEXT NOT NULL DEFAULT 'guest',
  daily_capacity INTEGER NOT NULL DEFAULT 8,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS experience_bookings (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reference TEXT NOT NULL UNIQUE,
  experience_id TEXT NOT NULL REFERENCES experiences(id),
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT,
  guests INTEGER NOT NULL DEFAULT 1,
  price REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  notes TEXT,
  reservation_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS folios (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
  number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled', 'void')),
  created_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS folio_charges (
  id TEXT PRIMARY KEY,
  folio_id TEXT NOT NULL REFERENCES folios(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'rooms'
    CHECK (department IN ('rooms', 'dining', 'spa', 'experiences', 'transport', 'other', 'tax')),
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL,
  tax_rate REAL NOT NULL DEFAULT 0,
  voided INTEGER NOT NULL DEFAULT 0,
  posted_by TEXT,
  posted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  folio_id TEXT REFERENCES folios(id) ON DELETE SET NULL,
  reservation_id TEXT,
  method TEXT NOT NULL CHECK (method IN ('cash', 'card', 'upi', 'bank', 'online')),
  amount REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'simulated', 'refunded', 'failed')),
  provider TEXT,
  provider_ref TEXT,
  reference TEXT,
  received_by TEXT,
  notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id),
  amount REAL NOT NULL,
  reason TEXT,
  issued_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  folio_id TEXT NOT NULL REFERENCES folios(id),
  reservation_id TEXT NOT NULL,
  number TEXT NOT NULL UNIQUE,
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  billing_address TEXT,
  subtotal REAL NOT NULL DEFAULT 0,
  tax_total REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  balance REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'void')),
  tax_note TEXT,
  issued_at TEXT,
  due_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL,
  amount REAL NOT NULL,
  tax_rate REAL NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Guest communication and system
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS guest_requests (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  reservation_id TEXT,
  guest_id TEXT,
  kind TEXT NOT NULL DEFAULT 'service',
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'done')),
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS guest_sessions (
  token TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  entity_type TEXT,
  entity_id TEXT,
  role_scope TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'in_app',
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_rooms_type ON rooms(room_type_id);
CREATE INDEX IF NOT EXISTS idx_nights_night ON reservation_nights(night);
CREATE INDEX IF NOT EXISTS idx_nights_res ON reservation_nights(reservation_id);
CREATE INDEX IF NOT EXISTS idx_res_dates ON reservations(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_res_status ON reservations(status);
CREATE INDEX IF NOT EXISTS idx_res_guest ON reservations(guest_id);
CREATE INDEX IF NOT EXISTS idx_res_reference ON reservations(reference);
CREATE INDEX IF NOT EXISTS idx_blocks_room ON room_blocks(room_id, from_date, to_date);
CREATE INDEX IF NOT EXISTS idx_hk_status ON housekeeping_tasks(status, property_id);
CREATE INDEX IF NOT EXISTS idx_maint_status ON maintenance_requests(status, property_id);
CREATE INDEX IF NOT EXISTS idx_dining_date ON dining_reservations(date, venue_id);
CREATE INDEX IF NOT EXISTS idx_spa_date ON spa_appointments(date, therapist_id);
CREATE INDEX IF NOT EXISTS idx_payments_created ON payments(created_at);
CREATE INDEX IF NOT EXISTS idx_charges_folio ON folio_charges(folio_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_guests_property ON guests(property_id);
CREATE INDEX IF NOT EXISTS idx_staff_sessions ON staff_sessions(expires_at);
