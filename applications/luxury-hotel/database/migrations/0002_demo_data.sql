-- Demo property, inventory, rate plans and a realistic operational dataset.
-- Every seeded business record is flagged is_demo = 1 or uses a DEMO- reference
-- and is labelled as sample data in the administration app.
-- Dates are relative to the day the migration runs so the dashboard stays alive.

INSERT OR IGNORE INTO properties (id, name, slug, legal_name, address, phone, email, timezone, currency, check_in_time, check_out_time, city_tax_per_adult_night, tax_rate, tax_note, settings_json, created_at)
VALUES ('prop-aurelle', 'Aurelle Heights', 'aurelle-heights', 'Aurelle Heights AG', 'Chemin des Mélèzes 12, 1997 Montvelle, Valais, Switzerland', '+41 27 555 01 80', 'stay@aurelleheights.ch', 'Europe/Zurich', 'CHF', '15:00', '11:00', 4.5, 0.038, 'Tax rates are configurable placeholders, not verified tax advice. Confirm with your accountant before invoicing.', '{"bookingPolicy":"pay_on_arrival","autoConfirmBookings":true,"housekeepingOnCheckout":true,"preArrivalDays":3,"feedbackDelayDays":1}', datetime('now'));

INSERT OR IGNORE INTO room_types (id, property_id, slug, name, description, size_sqm, max_adults, max_children, bed, base_rate, images_json, amenities_json, sort_order) VALUES
('rt-deluxe', 'prop-aurelle', 'deluxe-valley-room', 'Deluxe Valley Room', 'Grey felt, warm oak and a balcony onto the valley.', 38, 2, 1, 'King or twin', 640, '["deluxe","bath","terrace"]', '["South-facing balcony","Heated oak floors","Rain shower","Espresso machine","Smart TV","Bathrobes"]', 1),
('rt-panorama', 'prop-aurelle', 'panorama-suite', 'Panorama Suite', 'Corner glazing from floor to ceiling with the whole range in the window.', 62, 3, 1, 'King, sofa bed', 1180, '["panorama","bath","deluxe"]', '["Corner glazing","Freestanding stone bath","Separate sitting room","Hi-fi","Turndown","Fruit daily"]', 2),
('rt-spa', 'prop-aurelle', 'spa-suite', 'Spa Suite', 'A private cedar sauna, stone bath and direct access to the Stone Spa.', 70, 2, 0, 'King', 1390, '["bath","sauna","spa"]', '["Private sauna","Travertine bathroom","One treatment per guest","Spa access","In-suite breakfast"]', 3),
('rt-chalet', 'prop-aurelle', 'chalet-loft', 'Chalet Loft', 'Old timber beams, a stone fireplace and a mezzanine for the children.', 84, 4, 2, 'King, twin mezzanine', 1650, '["chalet","terrace","bath"]', '["Fireplace","Mezzanine","Ski boot room","Dining table","Private terrace"]', 4),
('rt-residence', 'prop-aurelle', 'heights-residence', 'Heights Residence', 'Three bedrooms, a travertine kitchen and a dedicated host.', 145, 6, 2, 'Two kings, twin room', 2900, '["residence","panorama","chalet"]', '["Three bedrooms","Kitchen","Residence host","Private chef","Ski valet","Two parking spaces"]', 5);

INSERT OR IGNORE INTO rooms (id, property_id, room_type_id, number, floor, status, housekeeping, notes, updated_at) VALUES
('room-101','prop-aurelle','rt-deluxe','101',1,'vacant','clean',NULL,datetime('now')),
('room-102','prop-aurelle','rt-deluxe','102',1,'vacant','clean',NULL,datetime('now')),
('room-103','prop-aurelle','rt-deluxe','103',1,'vacant','clean',NULL,datetime('now')),
('room-104','prop-aurelle','rt-deluxe','104',1,'vacant','clean',NULL,datetime('now')),
('room-105','prop-aurelle','rt-deluxe','105',1,'vacant','inspected',NULL,datetime('now')),
('room-106','prop-aurelle','rt-deluxe','106',1,'vacant','clean',NULL,datetime('now')),
('room-107','prop-aurelle','rt-deluxe','107',1,'vacant','clean',NULL,datetime('now')),
('room-108','prop-aurelle','rt-deluxe','108',1,'vacant','clean',NULL,datetime('now')),
('room-109','prop-aurelle','rt-deluxe','109',1,'vacant','dirty','Departure clean outstanding',datetime('now')),
('room-110','prop-aurelle','rt-deluxe','110',1,'vacant','clean',NULL,datetime('now')),
('room-111','prop-aurelle','rt-deluxe','111',1,'vacant','clean',NULL,datetime('now')),
('room-112','prop-aurelle','rt-deluxe','112',1,'vacant','clean',NULL,datetime('now')),
('room-201','prop-aurelle','rt-panorama','201',2,'occupied','clean',NULL,datetime('now')),
('room-202','prop-aurelle','rt-panorama','202',2,'vacant','clean',NULL,datetime('now')),
('room-203','prop-aurelle','rt-panorama','203',2,'vacant','clean',NULL,datetime('now')),
('room-204','prop-aurelle','rt-panorama','204',2,'vacant','clean',NULL,datetime('now')),
('room-205','prop-aurelle','rt-panorama','205',2,'vacant','clean','Held for pending reservation',datetime('now')),
('room-206','prop-aurelle','rt-panorama','206',2,'vacant','clean',NULL,datetime('now')),
('room-207','prop-aurelle','rt-panorama','207',2,'vacant','clean',NULL,datetime('now')),
('room-208','prop-aurelle','rt-panorama','208',2,'vacant','clean',NULL,datetime('now')),
('room-209','prop-aurelle','rt-panorama','209',2,'vacant','clean',NULL,datetime('now')),
('room-210','prop-aurelle','rt-panorama','210',2,'vacant','clean',NULL,datetime('now')),
('room-301','prop-aurelle','rt-spa','301',3,'occupied','clean',NULL,datetime('now')),
('room-302','prop-aurelle','rt-spa','302',3,'vacant','clean',NULL,datetime('now')),
('room-303','prop-aurelle','rt-spa','303',3,'vacant','clean',NULL,datetime('now')),
('room-304','prop-aurelle','rt-spa','304',3,'vacant','clean',NULL,datetime('now')),
('room-305','prop-aurelle','rt-spa','305',3,'vacant','dirty','Stayover clean requested',datetime('now')),
('room-306','prop-aurelle','rt-spa','306',3,'vacant','clean',NULL,datetime('now')),
('room-401','prop-aurelle','rt-chalet','401',4,'vacant','clean',NULL,datetime('now')),
('room-402','prop-aurelle','rt-chalet','402',4,'out_of_order','dirty','Fireplace flue inspection',datetime('now')),
('room-403','prop-aurelle','rt-chalet','403',4,'vacant','clean',NULL,datetime('now')),
('room-404','prop-aurelle','rt-chalet','404',4,'vacant','clean',NULL,datetime('now')),
('room-501','prop-aurelle','rt-residence','501',5,'vacant','inspected',NULL,datetime('now')),
('room-502','prop-aurelle','rt-residence','502',5,'vacant','clean',NULL,datetime('now'));

INSERT OR IGNORE INTO rate_plans (id, property_id, code, name, description, modifier, min_nights, cancellation_days, refundable, includes_breakfast) VALUES
('rp-flex','prop-aurelle','FLEX','Flexible','Breakfast for two, free cancellation until 7 days before arrival.',1,1,7,1,1),
('rp-adv','prop-aurelle','ADV','Advance saver','Breakfast included, 12% less, paid at booking and not refundable.',0.88,2,0,0,1),
('rp-corp','prop-aurelle','CORP','Corporate','Negotiated corporate rate, breakfast and WiFi included.',0.92,1,3,1,1);

INSERT OR IGNORE INTO offer_codes (id, property_id, code, name, discount, free_every, min_nights) VALUES
('of-stay','prop-aurelle','STAYLONGER','Stay Longer',0,4,4),
('of-snow','prop-aurelle','SNOWSPA','Snow & Spa',0.1,0,3),
('of-chef','prop-aurelle','CHEFSTABLE','The Chef''s Table',0.05,0,2),
('of-summer','prop-aurelle','EARLYSUMMER','Early Summer',0.15,0,2);

INSERT OR IGNORE INTO room_blocks (id, property_id, room_id, from_date, to_date, kind, reason, status, created_by, created_at)
VALUES ('block-402','prop-aurelle','room-402',date('now','-1 day'),date('now','+6 day'),'out_of_order','Fireplace flue inspection','active','Sample data',datetime('now'));

-- ---------------------------------------------------------------------------
-- Guests (sample)
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO guests (id, property_id, first_name, last_name, email, phone, country, preferences_json, dietary, loyalty_tier, notes, is_demo, created_at) VALUES
('guest-1','prop-aurelle','Clara','Moretti','clara.moretti@example.com','+39 340 555 0110','Italy','{"pillow":"soft","floor":"high","newspaper":"Corriere"}',NULL,'gold','Prefers a quiet room away from the lift.',1,datetime('now','-320 day')),
('guest-2','prop-aurelle','Matteo','Moretti','matteo.moretti@example.com','+39 340 555 0111','Italy','{"pillow":"firm"}','No shellfish','gold',NULL,1,datetime('now','-320 day')),
('guest-3','prop-aurelle','Amara','Okafor','amara.okafor@example.com','+44 7700 900123','United Kingdom','{"cot":true,"kidsClub":true}','Vegetarian','silver','Travelling with two children.',1,datetime('now','-190 day')),
('guest-4','prop-aurelle','Henrik','Lindqvist','henrik.lindqvist@example.com','+45 20 555 019','Denmark','{"wine":"red","table":"window"}',NULL,'none',NULL,1,datetime('now','-95 day')),
('guest-5','prop-aurelle','Sofia','Bianchi','sofia.bianchi@example.com','+41 79 555 0144','Switzerland','{"spa":"afternoon"}','Gluten free','silver',NULL,1,datetime('now','-60 day')),
('guest-6','prop-aurelle','James','Whitfield','james.whitfield@example.com','+1 415 555 0177','United States','{"transfer":"train"}',NULL,'none','Anniversary stay.',1,datetime('now','-20 day')),
('guest-7','prop-aurelle','Yuki','Tanaka','yuki.tanaka@example.com','+81 90 5555 0122','Japan','{"pillow":"soft"}','No dairy','none',NULL,1,datetime('now','-12 day')),
('guest-8','prop-aurelle','Elena','Petrova','elena.petrova@example.com','+33 6 55 55 01 88','France','{"residenceHost":true}',NULL,'gold',NULL,1,datetime('now','-8 day'));

-- ---------------------------------------------------------------------------
-- Reservations (sample): upcoming, in-house, departure today, pending, cancelled
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO reservations (id, property_id, reference, guest_id, status, source, check_in, check_out, adults, children, rate_plan_code, offer_code, room_total, tax_total, extras_total, total, balance_due, payment_status, currency, special_requests, arrival_time, is_demo, created_by, created_at, updated_at, confirmed_at, checked_in_at, checked_out_at, cancelled_at) VALUES
('res-demo-1','prop-aurelle','DEMO-1001','guest-1','confirmed','website',date('now','+3 day'),date('now','+6 day'),2,0,'FLEX',NULL,1920,27,0,1947,1947,'unpaid','CHF','High floor, quiet side.','15:00 – 18:00',1,'Sample data',datetime('now','-18 day'),datetime('now','-18 day'),datetime('now','-18 day'),NULL,NULL,NULL),
('res-demo-2','prop-aurelle','DEMO-1002','guest-2','checked_in','website',date('now','-1 day'),date('now','+2 day'),2,0,'FLEX',NULL,3540,27,0,3567,2567,'deposit','CHF','Champagne on arrival.','15:00 – 18:00',1,'Sample data',datetime('now','-30 day'),datetime('now','-1 day'),datetime('now','-30 day'),datetime('now','-1 day'),NULL,NULL),
('res-demo-3','prop-aurelle','DEMO-1003','guest-3','checked_in','phone',date('now','-2 day'),date('now','+1 day'),2,2,'FLEX',NULL,4170,27,0,4197,4197,'unpaid','CHF','Cot and two children''s breakfasts.','After 21:00',1,'Sample data',datetime('now','-40 day'),datetime('now','-2 day'),datetime('now','-40 day'),datetime('now','-2 day'),NULL,NULL),
('res-demo-4','prop-aurelle','DEMO-1004','guest-4','confirmed','website',date('now'),date('now','+2 day'),4,0,'CORP',NULL,3300,36,0,3336,3336,'unpaid','CHF','Late supper on the Terrace after arrival.','18:00 – 21:00',1,'Sample data',datetime('now','-6 day'),datetime('now','-6 day'),datetime('now','-6 day'),NULL,NULL,NULL),
('res-demo-5','prop-aurelle','DEMO-1005','guest-5','checked_out','website',date('now','-3 day'),date('now'),1,0,'FLEX',NULL,1920,27,190,2137,0,'paid','CHF','Gluten free breakfast.','15:00 – 18:00',1,'Sample data',datetime('now','-21 day'),datetime('now','-3 day'),datetime('now','-21 day'),datetime('now','-3 day'),datetime('now'),NULL),
('res-demo-6','prop-aurelle','DEMO-1006','guest-6','pending','website',date('now','+10 day'),date('now','+12 day'),2,0,'ADV',NULL,2076.8,18,0,2094.8,2094.8,'unpaid','CHF','Anniversary, quiet room.','15:00 – 18:00',1,'Sample data',datetime('now','-2 day'),datetime('now','-2 day'),NULL,NULL,NULL,NULL),
('res-demo-7','prop-aurelle','DEMO-1007','guest-7','cancelled','website',date('now','+14 day'),date('now','+16 day'),2,0,'FLEX',NULL,2360,18,0,2378,0,'refunded','CHF',NULL,NULL,1,'Sample data',datetime('now','-9 day'),datetime('now','-5 day'),NULL,NULL,NULL,datetime('now','-5 day')),
('res-demo-8','prop-aurelle','DEMO-1008','guest-8','confirmed','phone',date('now','+1 day'),date('now','+4 day'),4,0,'FLEX',NULL,8700,54,0,8754,8754,'unpaid','CHF','Residence host: ski passes for four.','After 21:00',1,'Sample data',datetime('now','-3 day'),datetime('now','-3 day'),datetime('now','-3 day'),NULL,NULL,NULL);

INSERT OR IGNORE INTO reservation_rooms (id, reservation_id, room_type_id, room_id, rate_plan_code, nightly_rate, nights, line_total) VALUES
('rr-1','res-demo-1','rt-deluxe','room-105','FLEX',640,3,1920),
('rr-2','res-demo-2','rt-panorama','room-201','FLEX',1180,3,3540),
('rr-3','res-demo-3','rt-spa','room-301','FLEX',1390,3,4170),
('rr-4','res-demo-4','rt-chalet','room-401','CORP',1650,2,3300),
('rr-5','res-demo-5','rt-deluxe','room-109','FLEX',640,3,1920),
('rr-6','res-demo-6','rt-panorama','room-205','ADV',1038.4,2,2076.8),
('rr-8','res-demo-8','rt-residence','room-501','FLEX',2900,3,8700);

INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
SELECT 'room-105', date('now', '+3 day', '+' || i || ' day'), 'res-demo-1' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
SELECT 'room-201', date('now', '-1 day', '+' || i || ' day'), 'res-demo-2' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
SELECT 'room-301', date('now', '-2 day', '+' || i || ' day'), 'res-demo-3' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 1)
SELECT 'room-401', date('now', '+' || i || ' day'), 'res-demo-4' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
SELECT 'room-109', date('now', '-3 day', '+' || i || ' day'), 'res-demo-5' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 1)
SELECT 'room-205', date('now', '+10 day', '+' || i || ' day'), 'res-demo-6' FROM n;
INSERT OR IGNORE INTO reservation_nights (room_id, night, reservation_id)
WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
SELECT 'room-501', date('now', '+1 day', '+' || i || ' day'), 'res-demo-8' FROM n;

INSERT OR IGNORE INTO reservation_guests (id, reservation_id, full_name, is_primary) VALUES
('rg-1','res-demo-1','Clara Moretti',1),
('rg-2','res-demo-2','Matteo Moretti',1),
('rg-3','res-demo-3','Amara Okafor',1),
('rg-4','res-demo-4','Henrik Lindqvist',1),
('rg-5','res-demo-5','Sofia Bianchi',1),
('rg-6','res-demo-6','James Whitfield',1),
('rg-8','res-demo-8','Elena Petrova',1);

INSERT OR IGNORE INTO reservation_status_history (id, reservation_id, from_status, to_status, note, actor, created_at) VALUES
('sh-1','res-demo-2',NULL,'pending','Booking received from the website.','Website',datetime('now','-30 day')),
('sh-2','res-demo-2','pending','confirmed','Confirmed by reservations.','reservations',datetime('now','-30 day')),
('sh-3','res-demo-2','confirmed','checked_in','Checked in to room 201.','front desk',datetime('now','-1 day')),
('sh-4','res-demo-5',NULL,'confirmed','Booking received from the website.','Website',datetime('now','-21 day')),
('sh-5','res-demo-5','confirmed','checked_in','Checked in to room 109.','front desk',datetime('now','-3 day')),
('sh-6','res-demo-5','checked_in','checked_out','Folio settled, room released to housekeeping.','front desk',datetime('now'));

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO maintenance_requests (id, property_id, room_id, title, description, priority, status, assigned_to, cost, reported_by, created_at) VALUES
('mr-1','prop-aurelle','room-402','Fireplace flue inspection','Soot smell reported by housekeeping. Room blocked for six nights.','high','scheduled','T. Brunner (external)',NULL,'Housekeeping',datetime('now','-1 day')),
('mr-2','prop-aurelle','room-305','Bathroom tap dripping','Slow drip from the basin mixer.','normal','open',NULL,NULL,'Front desk',datetime('now','-5 hour')),
('mr-3','prop-aurelle','room-110','Balcony door stiff','Handle needs adjustment before the next arrival.','low','resolved','M. Favre',80,'Housekeeping',datetime('now','-6 day'));

INSERT OR IGNORE INTO housekeeping_tasks (id, property_id, room_id, reservation_id, kind, priority, status, assigned_to, notes, due_at, created_at) VALUES
('hk-1','prop-aurelle','room-109','res-demo-5','departure','high','pending','A. Rossi','Departure clean after checkout. Room released for sale once inspected.',date('now','+4 hour'),datetime('now')),
('hk-2','prop-aurelle','room-305',NULL,'stayover','normal','in_progress','L. Meier','Guest requested fresh towels and a turndown.',date('now','+2 hour'),datetime('now','-1 hour')),
('hk-3','prop-aurelle','room-201','res-demo-2','stayover','normal','done','A. Rossi','In-house guest, light clean.',date('now'),datetime('now','-4 hour')),
('hk-4','prop-aurelle','room-402',NULL,'deep','low','pending',NULL,'Deep clean after maintenance resolves the flue.',date('now','+5 day'),datetime('now'));

INSERT OR IGNORE INTO staff_shifts (id, property_id, staff_id, starts_at, ends_at, department, notes, created_at)
SELECT 'shift-1', 'prop-aurelle', id, datetime('now','start of day','+7 hour'), datetime('now','start of day','+15 hour'), 'Front desk', 'Morning shift', datetime('now') FROM staff LIMIT 1;

-- ---------------------------------------------------------------------------
-- Dining
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO dining_tables (id, property_id, venue_id, label, seats, area) VALUES
('dt-l1','prop-aurelle','lumiere','L1',2,'Window'),('dt-l2','prop-aurelle','lumiere','L2',2,'Window'),
('dt-l3','prop-aurelle','lumiere','L3',4,'Centre'),('dt-l4','prop-aurelle','lumiere','L4',4,'Centre'),
('dt-l5','prop-aurelle','lumiere','L5',6,'Private'),('dt-l6','prop-aurelle','lumiere','L6',6,'Private'),
('dt-t1','prop-aurelle','terrace','T1',2,'Terrace'),('dt-t2','prop-aurelle','terrace','T2',2,'Terrace'),
('dt-t3','prop-aurelle','terrace','T3',4,'Terrace'),('dt-t4','prop-aurelle','terrace','T4',4,'Sunroom'),
('dt-t5','prop-aurelle','terrace','T5',4,'Sunroom'),('dt-t6','prop-aurelle','terrace','T6',6,'Sunroom'),
('dt-t7','prop-aurelle','terrace','T7',6,'Bar'),('dt-t8','prop-aurelle','terrace','T8',8,'Bar');

INSERT OR IGNORE INTO dining_reservations (id, property_id, reference, venue_id, table_id, guest_name, guest_email, guest_phone, date, time, party, status, notes, reservation_id, is_demo, created_at) VALUES
('dr-1','prop-aurelle','TB-DEMO01','lumiere','dt-l3','Matteo Moretti','matteo.moretti@example.com',NULL,date('now'),'19:30',2,'confirmed','Anniversary, window if possible.','res-demo-2',1,datetime('now','-2 day')),
('dr-2','prop-aurelle','TB-DEMO02','terrace','dt-t3','Amara Okafor','amara.okafor@example.com',NULL,date('now'),'12:30',4,'confirmed','One vegetarian, two children.','res-demo-3',1,datetime('now','-1 day')),
('dr-3','prop-aurelle','TB-DEMO03','lumiere','dt-l5','Henrik Lindqvist','henrik.lindqvist@example.com',NULL,date('now'),'20:00',4,'confirmed','Arrival supper.','res-demo-4',1,datetime('now','-1 day'));

-- ---------------------------------------------------------------------------
-- Spa and experiences
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO spa_treatments (id, property_id, name, category, minutes, price) VALUES
('alpine-deep-tissue','prop-aurelle','Alpine deep tissue','Massage',60,190),
('hot-stone','prop-aurelle','Warm river stones','Massage',90,260),
('pine-ritual','prop-aurelle','Pine forest ritual','Ritual',120,340),
('glacier-facial','prop-aurelle','Glacier water facial','Facial',75,230),
('altitude-facial','prop-aurelle','Altitude recovery facial','Facial',50,170),
('couples-ritual','prop-aurelle','Fireside ritual for two','Ritual',120,580),
('sunrise-yoga','prop-aurelle','Sunrise yoga','Movement',60,45),
('breath-cold','prop-aurelle','Breath and cold plunge','Movement',45,60);

INSERT OR IGNORE INTO therapists (id, property_id, name, specialties) VALUES
('th-1','prop-aurelle','Anna Rossi','Deep tissue, sports massage'),
('th-2','prop-aurelle','Lukas Meier','Stones, rituals'),
('th-3','prop-aurelle','Priya Nair','Facials, ayurveda'),
('th-4','prop-aurelle','Claire Dubois','Pregnancy, relaxation');

INSERT OR IGNORE INTO therapist_schedules (id, therapist_id, weekday, starts_at, ends_at) VALUES
('ts-1','th-1',0,'09:00','19:00'),('ts-2','th-1',1,'09:00','19:00'),('ts-3','th-1',2,'09:00','19:00'),('ts-4','th-1',3,'09:00','19:00'),('ts-5','th-1',4,'09:00','19:00'),('ts-6','th-1',5,'09:00','19:00'),('ts-7','th-1',6,'09:00','19:00'),
('ts-8','th-2',0,'10:00','18:00'),('ts-9','th-2',1,'10:00','18:00'),('ts-10','th-2',2,'10:00','18:00'),('ts-11','th-2',3,'10:00','18:00'),('ts-12','th-2',4,'10:00','18:00'),
('ts-13','th-3',2,'09:00','17:00'),('ts-14','th-3',3,'09:00','17:00'),('ts-15','th-3',4,'09:00','17:00'),('ts-16','th-3',5,'09:00','17:00'),('ts-17','th-3',6,'09:00','17:00'),
('ts-18','th-4',1,'09:00','17:00'),('ts-19','th-4',2,'09:00','17:00'),('ts-20','th-4',3,'09:00','17:00'),('ts-21','th-4',4,'09:00','17:00');

INSERT OR IGNORE INTO spa_appointments (id, property_id, reference, treatment_id, treatment_name, therapist_id, guest_name, guest_email, date, time, minutes, price, status, notes, reservation_id, is_demo, created_at) VALUES
('spa-1','prop-aurelle','SP-DEMO01','hot-stone','Warm river stones','th-1','Matteo Moretti','matteo.moretti@example.com',date('now'),'15:30',90,260,'confirmed','After the mountain.','res-demo-2',1,datetime('now','-2 day')),
('spa-2','prop-aurelle','SP-DEMO02','glacier-facial','Glacier water facial','th-3','Amara Okafor','amara.okafor@example.com',date('now'),'12:00',75,230,'confirmed',NULL,'res-demo-3',1,datetime('now','-1 day'));

INSERT OR IGNORE INTO experiences (id, property_id, name, category, duration, price, price_unit, daily_capacity) VALUES
('private-ski-guide','prop-aurelle','Private ski guiding','Winter','Full day',690,'group',4),
('snowshoe-hut','prop-aurelle','Snowshoes to the hut','Winter','4 hours',95,'guest',12),
('heli-transfer','prop-aurelle','Helicopter over the glaciers','Signature','45 minutes',1450,'flight',3),
('glacier-hike','prop-aurelle','Glacier valley hike','Summer','6 hours',120,'guest',10),
('meadow-walk','prop-aurelle','Alpine flower walk','Summer','3 hours',60,'guest',12),
('cellar-evening','prop-aurelle','An evening in the cellar','Signature','2 hours',160,'guest',8),
('lake-swim','prop-aurelle','Cold lake swim and sauna','Summer','2 hours',75,'guest',10),
('cooking-class','prop-aurelle','Cook with the chef','Signature','3 hours',210,'guest',6);

INSERT OR IGNORE INTO experience_bookings (id, property_id, reference, experience_id, guest_name, guest_email, date, time, guests, price, status, notes, reservation_id, is_demo, created_at) VALUES
('xb-1','prop-aurelle','EX-DEMO01','private-ski-guide','Clara Moretti','clara.moretti@example.com',date('now','+4 day'),'08:30',2,1380,'confirmed','Guide for two, off-piste.','res-demo-1',1,datetime('now','-10 day'));

-- ---------------------------------------------------------------------------
-- Finance
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO folios (id, property_id, reservation_id, number, status, created_at, closed_at) VALUES
('folio-1','prop-aurelle','res-demo-1','F-1001','open',datetime('now','-18 day'),NULL),
('folio-2','prop-aurelle','res-demo-2','F-1002','open',datetime('now','-30 day'),NULL),
('folio-3','prop-aurelle','res-demo-3','F-1003','open',datetime('now','-40 day'),NULL),
('folio-4','prop-aurelle','res-demo-4','F-1004','open',datetime('now','-6 day'),NULL),
('folio-5','prop-aurelle','res-demo-5','F-1005','settled',datetime('now','-21 day'),datetime('now')),
('folio-6','prop-aurelle','res-demo-6','F-1006','open',datetime('now','-2 day'),NULL),
('folio-8','prop-aurelle','res-demo-8','F-1008','open',datetime('now','-3 day'),NULL);

INSERT OR IGNORE INTO folio_charges (id, folio_id, description, department, quantity, unit_price, amount, tax_rate, posted_by, posted_at) VALUES
('fc-1','folio-1','Deluxe Valley Room · 3 nights','rooms',3,640,1920,0.038,'Website',datetime('now','-18 day')),
('fc-2','folio-1','City tax · 2 guests · 3 nights','tax',6,4.5,27,0,'Website',datetime('now','-18 day')),
('fc-3','folio-2','Panorama Suite · 3 nights','rooms',3,1180,3540,0.038,'Website',datetime('now','-30 day')),
('fc-4','folio-2','City tax · 2 guests · 3 nights','tax',6,4.5,27,0,'Website',datetime('now','-30 day')),
('fc-5','folio-3','Spa Suite · 3 nights','rooms',3,1390,4170,0.038,'Phone',datetime('now','-40 day')),
('fc-6','folio-3','City tax · 4 guests · 3 nights','tax',12,4.5,54,0,'Phone',datetime('now','-40 day')),
('fc-7','folio-4','Chalet Loft · 2 nights','rooms',2,1650,3300,0.038,'Website',datetime('now','-6 day')),
('fc-8','folio-4','City tax · 4 guests · 2 nights','tax',8,4.5,36,0,'Website',datetime('now','-6 day')),
('fc-9','folio-5','Deluxe Valley Room · 3 nights','rooms',3,640,1920,0.038,'Website',datetime('now','-21 day')),
('fc-10','folio-5','City tax · 1 guest · 3 nights','tax',3,4.5,13.5,0,'Website',datetime('now','-21 day')),
('fc-11','folio-5','Alpine deep tissue · 60 min','spa',1,190,190,0.081,'Spa',datetime('now','-2 day')),
('fc-12','folio-6','Panorama Suite · 2 nights','rooms',2,1038.4,2076.8,0.038,'Website',datetime('now','-2 day')),
('fc-13','folio-6','City tax · 2 guests · 2 nights','tax',4,4.5,18,0,'Website',datetime('now','-2 day')),
('fc-14','folio-8','Heights Residence · 3 nights','rooms',3,2900,8700,0.038,'Phone',datetime('now','-3 day')),
('fc-15','folio-8','City tax · 4 guests · 3 nights','tax',12,4.5,54,0,'Phone',datetime('now','-3 day'));

INSERT OR IGNORE INTO payments (id, property_id, folio_id, reservation_id, method, amount, status, provider, provider_ref, reference, received_by, notes, is_demo, created_at) VALUES
('pay-1','prop-aurelle','folio-2','res-demo-2','card',1000,'recorded','manual','', 'CARD-2211','Front desk','Deposit taken at booking.',1,datetime('now','-30 day')),
('pay-2','prop-aurelle','folio-5','res-demo-5','card',2137,'recorded','manual','', 'CARD-9982','Front desk','Settled at checkout.',1,datetime('now'));

INSERT OR IGNORE INTO invoices (id, property_id, folio_id, reservation_id, number, guest_name, guest_email, billing_address, subtotal, tax_total, total, amount_paid, balance, status, tax_note, issued_at, due_at, created_at) VALUES
('inv-1','prop-aurelle','folio-5','res-demo-5','INV-2026-0001','Sofia Bianchi','sofia.bianchi@example.com','Via Roma 4, 6900 Lugano, Switzerland',2137,13.5,2137,2137,0,'paid','Configured rates (VAT 3.8%, spa 8.1%). Not verified tax advice.',datetime('now'),datetime('now'),datetime('now'));

INSERT OR IGNORE INTO invoice_items (id, invoice_id, description, quantity, unit_price, amount, tax_rate) VALUES
('ii-1','inv-1','Deluxe Valley Room · 3 nights',3,640,1920,0.038),
('ii-2','inv-1','City tax · 1 guest · 3 nights',3,4.5,13.5,0),
('ii-3','inv-1','Alpine deep tissue · 60 min',1,190,190,0.081);

-- ---------------------------------------------------------------------------
-- Sample notifications and guest request
-- ---------------------------------------------------------------------------
INSERT OR IGNORE INTO notifications (id, property_id, kind, title, body, entity_type, entity_id, role_scope, delivery_status, created_at) VALUES
('notif-1','prop-aurelle','arrival_today','1 arrival expected today','DEMO-1004 · Chalet Loft · 4 guests · arrival 18:00 – 21:00','reservation','res-demo-4','front_desk,manager,owner','in_app',datetime('now','-2 hour')),
('notif-2','prop-aurelle','housekeeping','Departure clean outstanding','Room 109 has been vacated and needs inspection.','room','room-109','housekeeping,housekeeping_manager,front_desk','in_app',datetime('now','-1 hour')),
('notif-3','prop-aurelle','maintenance','Room 402 is out of order','Fireplace flue inspection scheduled; do not sell the room.','room','room-402','front_desk,maintenance,manager','in_app',datetime('now','-1 day')),
('notif-4','prop-aurelle','payment_pending','Balance outstanding on DEMO-1003','CHF 4,197.00 unpaid, guest in house.','reservation','res-demo-3','front_desk,finance','in_app',datetime('now','-4 hour'));

INSERT OR IGNORE INTO guest_requests (id, property_id, reservation_id, guest_id, kind, message, status, created_at) VALUES
('gr-1','prop-aurelle','res-demo-2','guest-2','service','Please send two still waters and a bowl of fruit to room 201.','open',datetime('now','-40 minute'));

INSERT OR IGNORE INTO audit_logs (id, property_id, actor, action, entity_type, entity_id, detail, created_at) VALUES
('audit-1','prop-aurelle','Sample data','seed','property','prop-aurelle','Demo dataset installed with flagged sample reservations, guests and payments.',datetime('now'));
