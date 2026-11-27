-- ---------------------------------------------------------------------------
-- Eating, drinking, parking and entertainment
-- Floor plans need coordinates on the tables, kitchens need menus and tabs,
-- the forecourt needs bays and movements, and the lounge needs a programme.
-- ---------------------------------------------------------------------------

ALTER TABLE dining_tables ADD COLUMN pos_x INTEGER NOT NULL DEFAULT 50;
ALTER TABLE dining_tables ADD COLUMN pos_y INTEGER NOT NULL DEFAULT 50;
ALTER TABLE dining_tables ADD COLUMN shape TEXT NOT NULL DEFAULT 'round';
ALTER TABLE dining_tables ADD COLUMN zone TEXT;

-- Lumière, the fine-dining room: pass at the top, bar on the right.
UPDATE dining_tables SET pos_x = 18, pos_y = 30, shape = 'round', zone = 'Window' WHERE id = 'dt-l1';
UPDATE dining_tables SET pos_x = 32, pos_y = 26, shape = 'round', zone = 'Window' WHERE id = 'dt-l2';
UPDATE dining_tables SET pos_x = 20, pos_y = 60, shape = 'round', zone = 'Centre' WHERE id = 'dt-l3';
UPDATE dining_tables SET pos_x = 38, pos_y = 58, shape = 'round', zone = 'Centre' WHERE id = 'dt-l4';
UPDATE dining_tables SET pos_x = 58, pos_y = 34, shape = 'booth', zone = 'Private' WHERE id = 'dt-l5';
UPDATE dining_tables SET pos_x = 62, pos_y = 64, shape = 'booth', zone = 'Private' WHERE id = 'dt-l6';

-- The terrace, with the sunroom and bar at the far end.
UPDATE dining_tables SET pos_x = 14, pos_y = 26, shape = 'round', zone = 'Terrace' WHERE id = 'dt-t1';
UPDATE dining_tables SET pos_x = 28, pos_y = 24, shape = 'round', zone = 'Terrace' WHERE id = 'dt-t2';
UPDATE dining_tables SET pos_x = 16, pos_y = 56, shape = 'round', zone = 'Terrace' WHERE id = 'dt-t3';
UPDATE dining_tables SET pos_x = 32, pos_y = 54, shape = 'round', zone = 'Sunroom' WHERE id = 'dt-t4';
UPDATE dining_tables SET pos_x = 46, pos_y = 26, shape = 'round', zone = 'Sunroom' WHERE id = 'dt-t5';
UPDATE dining_tables SET pos_x = 48, pos_y = 58, shape = 'round', zone = 'Sunroom' WHERE id = 'dt-t6';
UPDATE dining_tables SET pos_x = 68, pos_y = 32, shape = 'booth', zone = 'Bar' WHERE id = 'dt-t7';
UPDATE dining_tables SET pos_x = 70, pos_y = 64, shape = 'booth', zone = 'Bar' WHERE id = 'dt-t8';

-- The café: six tables around the counter and the window bench.
INSERT OR IGNORE INTO dining_tables (id, property_id, venue_id, label, seats, area, pos_x, pos_y, shape, zone) VALUES
('dt-c1','prop-aurelle','cafe','C1',2,'Window',18,30,'round','Window'),
('dt-c2','prop-aurelle','cafe','C2',2,'Window',32,26,'round','Window'),
('dt-c3','prop-aurelle','cafe','C3',4,'Counter',20,60,'round','Counter'),
('dt-c4','prop-aurelle','cafe','C4',4,'Counter',38,58,'round','Counter'),
('dt-c5','prop-aurelle','cafe','C5',6,'Lounge',62,32,'booth','Lounge'),
('dt-c6','prop-aurelle','cafe','C6',6,'Lounge',66,64,'booth','Lounge');

CREATE TABLE IF NOT EXISTS dining_menu_items (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  venue_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  price REAL NOT NULL,
  available INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO dining_menu_items (id, property_id, venue_id, name, description, category, price, available, sort_order) VALUES
('mn-l-1','prop-aurelle','lumiere','Chestnut velouté','Brown butter, sage oil, toasted seeds','Starters',19,1,1),
('mn-l-2','prop-aurelle','lumiere','Cured alpine char','Citrus, dill, rye crisp','Starters',26,1,2),
('mn-l-3','prop-aurelle','lumiere','Burrata & winter citrus','Blood orange, pistachio, basil','Starters',22,1,3),
('mn-l-4','prop-aurelle','lumiere','Rack of Valais lamb','Rosemary jus, potato fondant','Mains',58,1,4),
('mn-l-5','prop-aurelle','lumiere','Wild mushroom risotto','Aged parmesan, thyme','Mains',42,1,5),
('mn-l-6','prop-aurelle','lumiere','Line-caught perch','Beurre blanc, samphire','Mains',49,1,6),
('mn-l-7','prop-aurelle','lumiere','Dry-aged ribeye','Bone marrow butter, shallot','Mains',78,1,7),
('mn-l-8','prop-aurelle','lumiere','Saffron crème brûlée','Pear, cardamom','Desserts',18,1,8),
('mn-l-9','prop-aurelle','lumiere','Alpine cheese trolley','Six mountain cheeses, quince','Desserts',24,1,9),
('mn-l-10','prop-aurelle','lumiere','Fendant du Valais, glass','Chasselas, crisp and mineral','Cellar',14,1,10),
('mn-l-11','prop-aurelle','lumiere','Cornalin, bottle','Valais red, dark cherry','Cellar',86,1,11),
('mn-c-1','prop-aurelle','cafe','Single-origin espresso','Rotating micro-lot, double shot','Coffee',6,1,1),
('mn-c-2','prop-aurelle','cafe','Flat white','Whole milk or oat','Coffee',7.5,1,2),
('mn-c-3','prop-aurelle','cafe','Filter of the day','Batch brewed, bottomless before 11','Coffee',6.5,1,3),
('mn-c-4','prop-aurelle','cafe','Almond croissant','Baked at six, frangipane','Pastry',7,1,4),
('mn-c-5','prop-aurelle','cafe','Cardamom bun','Hand-rolled, pearl sugar','Pastry',6.5,1,5),
('mn-c-6','prop-aurelle','cafe','Tarte au citron','Torched meringue','Pastry',8,1,6),
('mn-c-7','prop-aurelle','cafe','Mountain board','Cheese, cured meat, pickles','Plates',24,1,7),
('mn-c-8','prop-aurelle','cafe','Croque monsieur','Gruyère, béchamel, sourdough','Plates',19,1,8),
('mn-c-9','prop-aurelle','cafe','Winter salad','Radicchio, pear, walnuts','Plates',17,1,9),
('mn-c-10','prop-aurelle','cafe','Fresh ginger tea','Lemon, mountain honey','Drinks',8,1,10),
('mn-c-11','prop-aurelle','cafe','Hot chocolate','Single origin, whipped cream','Drinks',9,1,11);

CREATE TABLE IF NOT EXISTS venue_orders (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  venue_id TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  table_id TEXT REFERENCES dining_tables(id) ON DELETE SET NULL,
  guest_name TEXT,
  items_json TEXT NOT NULL DEFAULT '[]',
  covers INTEGER NOT NULL DEFAULT 1,
  total REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'served', 'paid', 'void')),
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO venue_orders (id, property_id, venue_id, reference, table_id, guest_name, items_json, covers, total, status, created_at) VALUES
('vo-1','prop-aurelle','lumiere','VO-DEMO01','dt-l3','Matteo Moretti','[{"name":"Cured alpine char","price":26,"qty":2},{"name":"Cornalin, bottle","price":86,"qty":1}]',2,138,'open',datetime('now','-40 minute')),
('vo-2','prop-aurelle','cafe','VO-DEMO02','dt-c2','Clara Moretti','[{"name":"Flat white","price":7.5,"qty":2},{"name":"Cardamom bun","price":6.5,"qty":1}]',1,21.5,'served',datetime('now','-25 minute')),
('vo-3','prop-aurelle','cafe','VO-DEMO03','dt-c5','Priya Nair','[{"name":"Mountain board","price":24,"qty":1},{"name":"Fresh ginger tea","price":8,"qty":2}]',3,40,'paid',datetime('now','-2 hour'));

CREATE TABLE IF NOT EXISTS parking_bays (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  code TEXT NOT NULL,
  level TEXT NOT NULL,
  zone TEXT,
  kind TEXT NOT NULL DEFAULT 'standard' CHECK (kind IN ('standard', 'ev', 'coach', 'valet')),
  status TEXT NOT NULL DEFAULT 'free' CHECK (status IN ('free', 'occupied', 'reserved', 'blocked')),
  rate_per_hour REAL NOT NULL DEFAULT 4,
  UNIQUE (property_id, code)
);

INSERT OR IGNORE INTO parking_bays (id, property_id, code, level, zone, kind, status, rate_per_hour) VALUES
('pb-101','prop-aurelle','P1-01','P1','West','standard','free',4),
('pb-102','prop-aurelle','P1-02','P1','West','standard','occupied',4),
('pb-103','prop-aurelle','P1-03','P1','West','ev','free',5),
('pb-104','prop-aurelle','P1-04','P1','West','ev','free',5),
('pb-105','prop-aurelle','P1-05','P1','West','ev','occupied',5),
('pb-106','prop-aurelle','P1-06','P1','West','standard','free',4),
('pb-107','prop-aurelle','P1-07','P1','Lobby','valet','reserved',8),
('pb-108','prop-aurelle','P1-08','P1','Lobby','valet','free',8),
('pb-109','prop-aurelle','P1-09','P1','Lobby','standard','free',4),
('pb-110','prop-aurelle','P1-10','P1','Lobby','standard','free',4),
('pb-111','prop-aurelle','P1-11','P1','East','standard','blocked',4),
('pb-112','prop-aurelle','P1-12','P1','East','coach','free',12),
('pb-201','prop-aurelle','P2-01','P2','East','standard','free',4),
('pb-202','prop-aurelle','P2-02','P2','East','standard','free',4),
('pb-203','prop-aurelle','P2-03','P2','East','standard','occupied',4),
('pb-204','prop-aurelle','P2-04','P2','East','standard','free',4),
('pb-205','prop-aurelle','P2-05','P2','East','ev','free',5),
('pb-206','prop-aurelle','P2-06','P2','East','ev','free',5),
('pb-207','prop-aurelle','P2-07','P2','Courtyard','valet','free',8),
('pb-208','prop-aurelle','P2-08','P2','Courtyard','valet','free',8);

CREATE TABLE IF NOT EXISTS parking_sessions (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  bay_id TEXT NOT NULL REFERENCES parking_bays(id) ON DELETE CASCADE,
  reference TEXT NOT NULL UNIQUE,
  plate TEXT NOT NULL,
  guest_name TEXT,
  vehicle TEXT,
  arrived_at TEXT NOT NULL,
  departed_at TEXT,
  amount REAL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'void')),
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO parking_sessions (id, property_id, bay_id, reference, plate, guest_name, vehicle, arrived_at, departed_at, amount, status, created_at) VALUES
('ps-1','prop-aurelle','pb-102','PK-DEMO01','VS 482 913','Matteo Moretti','Range Rover Sport',datetime('now','-3 hour'),NULL,NULL,'active',datetime('now','-3 hour')),
('ps-2','prop-aurelle','pb-105','PK-DEMO02','ZH 771 204','Amara Okafor','Tesla Model Y',datetime('now','-70 minute'),NULL,NULL,'active',datetime('now','-70 minute')),
('ps-3','prop-aurelle','pb-203','PK-DEMO03','BE 330 118','Henrik Lindqvist','Audi A6 Avant',datetime('now','-5 hour'),NULL,NULL,'active',datetime('now','-5 hour')),
('ps-4','prop-aurelle','pb-101','PK-DEMO04','GE 220 447','Clara Moretti','Mini Cooper SE',datetime('now','-6 hour'),datetime('now','-2 hour'),16,'closed',datetime('now','-6 hour')),
('ps-5','prop-aurelle','pb-106','PK-DEMO05','FR 908 771','Lukas Meier','Volvo V60',datetime('now','-8 hour'),datetime('now','-4 hour'),16,'closed',datetime('now','-8 hour'));

CREATE TABLE IF NOT EXISTS entertainment_events (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  venue TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  doors_at TEXT,
  duration_minutes INTEGER NOT NULL DEFAULT 90,
  capacity INTEGER NOT NULL DEFAULT 60,
  tickets_sold INTEGER NOT NULL DEFAULT 0,
  price REAL NOT NULL DEFAULT 0,
  host TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'doors', 'live', 'sold_out', 'completed', 'cancelled')),
  description TEXT,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO entertainment_events (id, property_id, title, kind, venue, starts_at, doors_at, duration_minutes, capacity, tickets_sold, price, host, status, description, created_at) VALUES
('ev-1','prop-aurelle','Fireside jazz — Trio Nocturne','Live music','The Fireside Lounge',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+20 hours')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+19 hours','+30 minutes')),120,70,54,35,'Trio Nocturne','scheduled','Double bass, piano and brushed drums by the fire. Two sets with a short interval.',datetime('now','-6 day')),
('ev-2','prop-aurelle','Cellar tasting: Cornalin vertical','Tasting','The Cellar',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+1 day','+18 hours')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+1 day','+17 hours','+45 minutes')),105,18,18,90,'Sommelier Claire','sold_out','Five vintages poured beside the barrels, with mountain cheese.',datetime('now','-4 day')),
('ev-3','prop-aurelle','Alpine film night','Screening','Screening room',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+2 day','+21 hours')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+2 day','+20 hours','+30 minutes')),95,40,22,20,'House programme','scheduled','Restored climbing films from the valley archive. Blankets and cocoa served.',datetime('now','-3 day')),
('ev-4','prop-aurelle','DJ set — Glacier Sessions','DJ','Terrace bar',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+3 day','+22 hours')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+3 day','+21 hours')),180,120,61,25,'Nadia Bloom','scheduled','Deep house under the heat lamps, with a late snack menu.',datetime('now','-2 day')),
('ev-5','prop-aurelle','Sunday brunch quartet','Live music','Lumière',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+4 day','+11 hours','+30 minutes')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','start of day','+4 day','+11 hours')),150,60,30,0,'String quartet','scheduled','Strings with the brunch service. Included for in-house guests.',datetime('now','-1 day')),
('ev-6','prop-aurelle','Vinyl & vermouth','Listening','The Fireside Lounge',strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','-1 day','start of day','+19 hours')),strftime('%Y-%m-%dT%H:%M:%SZ', datetime('now','-1 day','start of day','+18 hours','+30 minutes')),120,50,50,15,'Collective 33','completed','Records from the owner''s shelf, paired with three vermouths.',datetime('now','-8 day'));

CREATE INDEX IF NOT EXISTS idx_menu_venue ON dining_menu_items(venue_id, category);
CREATE INDEX IF NOT EXISTS idx_orders_venue ON venue_orders(venue_id, status);
CREATE INDEX IF NOT EXISTS idx_parking_sessions_status ON parking_sessions(status, arrived_at);
CREATE INDEX IF NOT EXISTS idx_entertainment_starts ON entertainment_events(starts_at);
