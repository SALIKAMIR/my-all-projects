import { eachNight, nightsBetween, weekday } from '../../../shared/dates'
import { all, audit, getProperty, money, notify, nowISO, one, reference, run } from './db'

export type QuoteInput = {
  roomSlug: string
  checkIn: string
  checkOut: string
  adults: number
  children: number
  rateCode: string
  offerCode?: string | null
}

export type Quote = {
  roomTypeId: string
  roomTypeName: string
  roomSlug: string
  nights: number
  nightly: { date: string; amount: number }[]
  roomTotal: number
  rateSaving: number
  offerSaving: number
  cityTax: number
  total: number
  currency: string
  rateCode: string
  rateName: string
  offerCode: string | null
  offerName: string | null
  cancellationDays: number
  refundable: boolean
  includesBreakfast: boolean
  closedNights: string[]
  minNights: number
  error?: string
}

type RoomTypeRow = {
  id: string
  slug: string
  name: string
  base_rate: number
  max_adults: number
  max_children: number
}

type RateRow = {
  code: string
  name: string
  modifier: number
  min_nights: number
  cancellation_days: number
  refundable: number
  includes_breakfast: number
}

type OfferRow = { code: string; name: string; discount: number; free_every: number; min_nights: number }

/**
 * Authoritative price of a stay. The server recomputes this for every booking;
 * the browser figure is only ever a preview.
 */
export async function quoteStay(db: D1Database, input: QuoteInput): Promise<Quote | null> {
  const property = await getProperty(db)
  const room = await one<RoomTypeRow>(
    db,
    'SELECT id, slug, name, base_rate, max_adults, max_children FROM room_types WHERE slug = ? AND property_id = ? AND active = 1',
    [input.roomSlug, property.id],
  )
  if (!room) return null
  const rate = await one<RateRow>(
    db,
    'SELECT code, name, modifier, min_nights, cancellation_days, refundable, includes_breakfast FROM rate_plans WHERE code = ? AND property_id = ? AND active = 1',
    [input.rateCode, property.id],
  )
  if (!rate) return null

  const nights = nightsBetween(input.checkIn, input.checkOut)
  if (nights <= 0) return null

  const offer = input.offerCode
    ? await one<OfferRow>(
        db,
        'SELECT code, name, discount, free_every, min_nights FROM offer_codes WHERE code = ? AND property_id = ? AND active = 1',
        [input.offerCode.toUpperCase(), property.id],
      )
    : null

  const calendar = await all<{ date: string; adjustment: number; min_nights: number | null; closed: number }>(
    db,
    `SELECT date, adjustment, min_nights, closed FROM rate_calendar
      WHERE property_id = ? AND date >= ? AND date < ? AND (room_type_id IS NULL OR room_type_id = ?)`,
    [property.id, input.checkIn, input.checkOut, room.id],
  )
  const byDate = new Map(calendar.map((c) => [c.date, c]))
  const weekendUplift = Number(property.settings.weekendUplift ?? 0)

  const closedNights: string[] = []
  let gross = 0
  let calendarMinNights = 0
  const nightly: { date: string; amount: number }[] = []
  for (const night of eachNight(input.checkIn, input.checkOut)) {
    const override = byDate.get(night)
    if (override) {
      calendarMinNights = Math.max(calendarMinNights, override.min_nights ?? 0)
      if (override.closed) {
        closedNights.push(night)
        nightly.push({ date: night, amount: 0 })
        continue
      }
    }
    const day = weekday(night)
    const weekendFactor = weekendUplift > 0 && (day === 5 || day === 6) ? 1 + weekendUplift : 1
    const amount = money(Number(room.base_rate) * weekendFactor * (1 + Number(override?.adjustment ?? 0)))
    gross = money(gross + amount)
    nightly.push({ date: night, amount })
  }

  const roomTotal = money(gross * Number(rate.modifier))
  const rateSaving = money(gross - roomTotal)

  let offerSaving = 0
  let offerName: string | null = null
  if (offer && nights >= offer.min_nights && closedNights.length === 0) {
    const freeNights = offer.free_every > 0 ? Math.floor(nights / offer.free_every) : 0
    const average = roomTotal / nights
    offerSaving = money(Math.min(roomTotal, freeNights * average + Math.max(0, roomTotal - freeNights * average) * Number(offer.discount)))
    offerName = offer.name
  }

  const cityTax = money(property.city_tax_per_adult_night * Math.max(1, input.adults) * nights)
  const total = money(roomTotal - offerSaving + cityTax)
  const minNights = Math.max(Number(rate.min_nights), offer?.min_nights ?? 0, calendarMinNights)

  return {
    roomTypeId: String(room.id),
    roomTypeName: String(room.name),
    roomSlug: String(room.slug),
    nights,
    nightly,
    roomTotal,
    rateSaving,
    offerSaving,
    cityTax,
    total,
    currency: property.currency,
    rateCode: String(rate.code),
    rateName: String(rate.name),
    offerCode: offerSaving > 0 ? String(offer!.code) : null,
    offerName,
    cancellationDays: Number(rate.cancellation_days),
    refundable: Number(rate.refundable) === 1,
    includesBreakfast: Number(rate.includes_breakfast) === 1,
    closedNights,
    minNights,
    error: closedNights.length
      ? 'This room is closed for sale on some of your nights.'
      : nights < minNights
        ? `This rate needs at least ${minNights} nights.`
        : undefined,
  }
}

const AVAILABILITY_SQL = `
  SELECT rt.id, rt.slug, rt.name, rt.max_adults, rt.max_children, rt.base_rate,
    (SELECT COUNT(*) FROM rooms r WHERE r.room_type_id = rt.id AND r.status <> 'out_of_order') AS total_rooms,
    (SELECT COUNT(*) FROM rooms r
       WHERE r.room_type_id = rt.id AND r.status <> 'out_of_order'
         AND NOT EXISTS (SELECT 1 FROM reservation_nights n WHERE n.room_id = r.id AND n.night >= ?1 AND n.night < ?2)
         AND NOT EXISTS (SELECT 1 FROM room_blocks b WHERE b.room_id = r.id AND b.status = 'active' AND b.from_date < ?2 AND b.to_date > ?1)
    ) AS available_rooms
  FROM room_types rt
  WHERE rt.property_id = ?3 AND rt.active = 1
  ORDER BY rt.sort_order`

export type AvailabilityRow = {
  slug: string
  name: string
  roomsLeft: number
  totalRooms: number
  fits: boolean
  nightlyFrom: number
}

export async function availability(
  db: D1Database,
  input: { checkIn: string; checkOut: string; adults: number; children: number },
): Promise<AvailabilityRow[]> {
  const property = await getProperty(db)
  const rows = await all<{
    slug: string
    name: string
    max_adults: number
    max_children: number
    base_rate: number
    total_rooms: number
    available_rooms: number
  }>(db, AVAILABILITY_SQL, [input.checkIn, input.checkOut, property.id])
  return rows.map((r) => ({
    slug: String(r.slug),
    name: String(r.name),
    roomsLeft: Number(r.available_rooms),
    totalRooms: Number(r.total_rooms),
    fits: input.adults <= Number(r.max_adults) && input.children <= Number(r.max_children),
    nightlyFrom: Number(r.base_rate),
  }))
}

/** Physical rooms of a type that are free for every night and not blocked. */
export async function candidateRooms(
  db: D1Database,
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  excludeReservationId?: string,
) {
  return all<{ id: string; number: string }>(
    db,
    `SELECT r.id, r.number FROM rooms r
      WHERE r.room_type_id = ?
        AND r.status <> 'out_of_order'
        AND NOT EXISTS (SELECT 1 FROM reservation_nights n WHERE n.room_id = r.id AND n.night >= ? AND n.night < ? AND (? IS NULL OR n.reservation_id <> ?))
        AND NOT EXISTS (SELECT 1 FROM room_blocks b WHERE b.room_id = r.id AND b.status = 'active' AND b.from_date < ? AND b.to_date > ?)
      ORDER BY CASE r.housekeeping WHEN 'inspected' THEN 0 WHEN 'clean' THEN 1 ELSE 2 END, r.number
      LIMIT 6`,
    [roomTypeId, checkIn, checkOut, excludeReservationId ?? null, excludeReservationId ?? null, checkOut, checkIn],
  )
}

export async function upsertGuest(
  db: D1Database,
  propertyId: string,
  input: { name: string; email: string; phone?: string; requests?: string },
) {
  const email = input.email.trim().toLowerCase()
  const existing = await one<{ id: string }>(db, 'SELECT id FROM guests WHERE property_id = ? AND email = ?', [propertyId, email])
  if (existing) {
    await run(db, 'UPDATE guests SET phone = COALESCE(?, phone) WHERE id = ?', [input.phone?.trim() || null, existing.id])
    return existing.id
  }
  const id = crypto.randomUUID()
  const parts = input.name.trim().split(/\s+/)
  const first = parts.shift() ?? 'Guest'
  const last = parts.join(' ') || '—'
  await run(
    db,
    `INSERT INTO guests (id, property_id, first_name, last_name, email, phone, country, preferences_json, loyalty_tier, is_demo, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,0,?)`,
    [id, propertyId, first, last, email, input.phone?.trim() || null, null, '{}', 'none', nowISO()],
  )
  return id
}

export type CreateBookingInput = {
  roomSlug: string
  checkIn: string
  checkOut: string
  adults: number
  children: number
  rateCode: string
  offerCode?: string | null
  name: string
  email: string
  phone?: string
  requests?: string
  arrivalTime?: string
  source?: 'website' | 'walk_in' | 'phone'
  createdBy?: string
}

export type CreateBookingResult =
  | { ok: true; reference: string; total: number; nights: number; reservationId: string; roomNumber: string; quote: Quote }
  | { ok: false; status: number; error: string; fieldErrors?: Record<string, string> }

/**
 * Allocates a physical room and writes the reservation, its night locks, folio
 * and audit trail in one atomic D1 batch. The (room_id, night) primary key makes
 * a second allocation of the same room-night impossible, even concurrently.
 */
export async function createBooking(db: D1Database, input: CreateBookingInput): Promise<CreateBookingResult> {
  const quote = await quoteStay(db, input)
  if (!quote) return { ok: false, status: 422, error: 'We could not price this stay.', fieldErrors: { room: 'Choose a room.' } }
  if (quote.closedNights.length) {
    return {
      ok: false,
      status: 409,
      error: `${quote.roomTypeName} is closed for sale on some of those nights.`,
      fieldErrors: { room: 'Closed for sale on these dates.' },
    }
  }
  if (quote.nights < quote.minNights) {
    return { ok: false, status: 422, error: `This rate needs at least ${quote.minNights} nights.`, fieldErrors: { checkOut: `Minimum ${quote.minNights} nights.` } }
  }

  const property = await getProperty(db)
  const guestId = await upsertGuest(db, property.id, input)
  const rooms = await candidateRooms(db, quote.roomTypeId, input.checkIn, input.checkOut)
  if (!rooms.length) {
    return {
      ok: false,
      status: 409,
      error: 'That room type sold out while you were booking. Choose another room or other dates.',
      fieldErrors: { room: 'Fully booked for these dates.' },
    }
  }

  const candidates = rooms.slice(0, 4)
  for (const room of candidates) {
    const reservationId = crypto.randomUUID()
    const ref = reference('AH')
    const nights = eachNight(input.checkIn, input.checkOut)
    const now = nowISO()
    const autoConfirm = property.settings.autoConfirmBookings !== false
    const status = autoConfirm ? 'confirmed' : 'pending'
    const guestName = input.name.trim()
    const statements = [
      db.prepare(
        `INSERT INTO reservations (id, property_id, reference, guest_id, status, source, check_in, check_out, adults, children, rate_plan_code, offer_code, room_total, tax_total, extras_total, total, balance_due, payment_status, currency, special_requests, arrival_time, is_demo, created_by, created_at, updated_at, confirmed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?)`,
      ).bind(
        reservationId, property.id, ref, guestId, status, input.source ?? 'website', input.checkIn, input.checkOut,
        input.adults, input.children, quote.rateCode, quote.offerCode, quote.roomTotal, quote.cityTax, 0, quote.total,
        quote.total, 'unpaid', property.currency, input.requests?.trim() || null, input.arrivalTime || null,
        input.createdBy ?? 'Guest (website)', now, now, autoConfirm ? now : null,
      ),
      db.prepare(
        'INSERT INTO reservation_rooms (id, reservation_id, room_type_id, room_id, rate_plan_code, nightly_rate, nights, line_total) VALUES (?,?,?,?,?,?,?,?)',
      ).bind(crypto.randomUUID(), reservationId, quote.roomTypeId, room.id, quote.rateCode, money(quote.roomTotal / quote.nights), quote.nights, quote.roomTotal),
      ...nights.map((night) =>
        db.prepare('INSERT INTO reservation_nights (room_id, night, reservation_id) VALUES (?,?,?)').bind(room.id, night, reservationId),
      ),
      db.prepare('INSERT INTO reservation_guests (id, reservation_id, full_name, is_primary) VALUES (?,?,?,1)').bind(crypto.randomUUID(), reservationId, guestName),
      db.prepare('INSERT INTO folios (id, property_id, reservation_id, number, status, created_at) VALUES (?,?,?,?,?,?)').bind(
        crypto.randomUUID(), property.id, reservationId, `F-${ref.slice(3)}`, 'open', now,
      ),
      db.prepare(
        'INSERT INTO folio_charges (id, folio_id, description, department, quantity, unit_price, amount, tax_rate, posted_by, posted_at) VALUES (?, (SELECT id FROM folios WHERE reservation_id = ?), ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(crypto.randomUUID(), reservationId, `${quote.roomTypeName} · ${quote.nights} nights`, 'rooms', quote.nights, money(quote.roomTotal / quote.nights), quote.roomTotal, property.tax_rate, 'Booking engine', now),
      db.prepare(
        'INSERT INTO folio_charges (id, folio_id, description, department, quantity, unit_price, amount, tax_rate, posted_by, posted_at) VALUES (?, (SELECT id FROM folios WHERE reservation_id = ?), ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(crypto.randomUUID(), reservationId, `City tax · ${input.adults} guests · ${quote.nights} nights`, 'tax', input.adults * quote.nights, property.city_tax_per_adult_night, quote.cityTax, 0, 'Booking engine', now),
      db.prepare(
        'INSERT INTO reservation_status_history (id, reservation_id, from_status, to_status, note, actor, created_at) VALUES (?,?,?,?,?,?,?)',
      ).bind(crypto.randomUUID(), reservationId, null, status, 'Booking created.', input.createdBy ?? 'Website', now),
    ]

    try {
      await db.batch(statements)
    } catch {
      // A room-night was taken between the query and the write: try the next room.
      continue
    }

    await notify(db, {
      propertyId: property.id,
      kind: 'reservation_created',
      title: `New booking ${ref}`,
      body: `${quote.roomTypeName} · ${input.checkIn} → ${input.checkOut} · ${input.adults} adults${input.children ? `, ${input.children} children` : ''} · ${property.currency} ${quote.total.toFixed(2)}`,
      entityType: 'reservation',
      entityId: reservationId,
      roleScope: 'front_desk,reservation_manager,manager,owner',
    })
    await audit(db, property.id, input.createdBy ?? 'Website', 'reservation.created', 'reservation', reservationId, `${ref} allocated room ${room.number}`)

    return { ok: true, reference: ref, total: quote.total, nights: quote.nights, reservationId, roomNumber: room.number, quote }
  }

  return { ok: false, status: 409, error: 'The last room sold out while you were booking. Please choose other dates.', fieldErrors: { room: 'Fully booked for these dates.' } }
}

export async function releaseNights(db: D1Database, reservationId: string) {
  await run(db, 'DELETE FROM reservation_nights WHERE reservation_id = ?', [reservationId])
}

