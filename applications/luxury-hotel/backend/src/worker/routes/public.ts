import { Hono } from 'hono'

import { CONTACT, EXPERIENCES, SPA, TREATMENTS, VENUES } from '../../../../shared/content'
import { parseISO } from '../../../../shared/dates'
import { validateBooking, validateContact, validateExperience, validateStay, validateSubscribe, validateTable, validateTreatment } from '../../../../shared/validation'
import { all, getProperty, money, notify, nowISO, one, reference, run, type Env } from '../db'
import type { Vars } from '../auth'
import { availability, createBooking, quoteStay } from '../booking'
import { body, errors } from '../http'

export const publicRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

const RATE_CODES: Record<string, string> = { flexible: 'FLEX', advance: 'ADV', FLEX: 'FLEX', ADV: 'ADV', CORP: 'CORP' }

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

publicRoutes.get('/health', async (c) => {
  const row = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM room_types')
  return c.json({ ok: true, database: 'd1', roomTypes: Number(row?.count ?? 0) })
})

/**
 * The public price list. The management system edits base rates; this route is
 * what the website reads, so a rate change in the workspace is a website change.
 */
publicRoutes.get('/rates', async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const rows = await all<{ slug: string; name: string; base_rate: number; max_adults: number; max_children: number; active: number; sort_order: number }>(
    db,
    'SELECT slug, name, base_rate, max_adults, max_children, active, sort_order FROM room_types WHERE property_id = ? ORDER BY sort_order',
    [property.id],
  )
  const offers = await all<{ code: string; name: string; discount: number; free_every: number; min_nights: number }>(
    db,
    'SELECT code, name, discount, free_every, min_nights FROM offer_codes WHERE property_id = ? AND active = 1',
    [property.id],
  )
  return c.json({
    currency: property.currency,
    cityTaxPerAdultNight: property.city_tax_per_adult_night,
    updatedAt: new Date().toISOString(),
    rooms: rows.map((r) => ({
      slug: String(r.slug),
      name: String(r.name),
      price: Number(r.base_rate),
      maxGuests: Number(r.max_adults) + Number(r.max_children),
      maxAdults: Number(r.max_adults),
      active: Number(r.active) === 1,
    })),
    offers: offers.map((o) => ({
      code: String(o.code),
      name: String(o.name),
      discount: Number(o.discount),
      freeEvery: Number(o.free_every),
      minNights: Number(o.min_nights),
    })),
  })
})

/** Real availability from the database, with a server-priced quote per room type. */
publicRoutes.get('/availability', async (c) => {
  const q = c.req.query()
  const stay = { checkIn: q.checkIn, checkOut: q.checkOut, adults: Number(q.adults ?? 2), children: Number(q.children ?? 0) }
  const fieldErrors = validateStay(stay)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)

  const rows = await availability(c.env.DB, { checkIn: stay.checkIn!, checkOut: stay.checkOut!, adults: stay.adults, children: stay.children })

  const rooms = await Promise.all(
    rows.map(async (row) => {
      const base = {
        roomSlug: row.slug,
        checkIn: stay.checkIn!,
        checkOut: stay.checkOut!,
        adults: stay.adults,
        children: stay.children,
        offerCode: q.offer ?? null,
      }
      // Both published rate plans, priced by the server, so the rate cards on
      // the booking step always match what will be charged.
      const quote = await quoteStay(c.env.DB, { ...base, rateCode: 'FLEX' })
      const advance = await quoteStay(c.env.DB, { ...base, rateCode: 'ADV' })
      return {
        slug: row.slug,
        name: row.name,
        available: row.roomsLeft > 0,
        roomsLeft: row.roomsLeft,
        totalRooms: row.totalRooms,
        fits: row.fits,
        nightly: row.nightlyFrom,
        total: quote?.total ?? null,
        totals: { FLEX: quote?.total ?? null, ADV: advance?.total ?? null },
        quote,
        advance,
      }
    }),
  )
  return c.json({ rooms, checkIn: stay.checkIn, checkOut: stay.checkOut })
})

publicRoutes.get('/quote', async (c) => {
  const q = c.req.query()
  const stay = { checkIn: q.checkIn, checkOut: q.checkOut, adults: Number(q.adults ?? 2), children: Number(q.children ?? 0) }
  const fieldErrors = validateStay(stay)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)
  if (!q.room) return errors({ room: 'Choose a room.' })
  const quote = await quoteStay(c.env.DB, {
    roomSlug: q.room,
    checkIn: stay.checkIn!,
    checkOut: stay.checkOut!,
    adults: stay.adults,
    children: stay.children,
    rateCode: RATE_CODES[q.rate ?? 'flexible'] ?? 'FLEX',
    offerCode: q.offer ?? null,
  })
  if (!quote) return c.json({ error: 'We could not price this stay.' }, 422)
  return c.json({ quote })
})

publicRoutes.post('/bookings', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateBooking(payload)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)

  const result = await createBooking(c.env.DB, {
    roomSlug: String(payload.room),
    checkIn: String(payload.checkIn),
    checkOut: String(payload.checkOut),
    adults: Number(payload.adults),
    children: Number(payload.children ?? 0),
    rateCode: RATE_CODES[String(payload.rate)] ?? 'FLEX',
    offerCode: typeof payload.offer === 'string' ? payload.offer : null,
    name: String(payload.name),
    email: String(payload.email),
    phone: typeof payload.phone === 'string' ? payload.phone : undefined,
    requests: typeof payload.requests === 'string' ? payload.requests : undefined,
    arrivalTime: typeof payload.arrival === 'string' ? payload.arrival : undefined,
  })
  if (!result.ok) return c.json({ error: result.error, fieldErrors: result.fieldErrors }, result.status as 409)
  return c.json(
    {
      ok: true,
      reference: result.reference,
      total: result.total,
      nights: result.nights,
      offer: result.quote.offerCode,
      roomNumber: result.roomNumber,
      quote: result.quote,
    },
    201,
  )
})

publicRoutes.post('/tables', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateTable(payload)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)

  const property = await getProperty(c.env.DB)
  const venue = VENUES.find((v) => v.id === payload.venue)!
  const date = String(payload.date)
  const slot = String(payload.time)
  const party = Number(payload.party)

  const capacity = await one<{ seats: number }>(c.env.DB, 'SELECT COALESCE(SUM(seats), 0) AS seats FROM dining_tables WHERE property_id = ? AND venue_id = ? AND active = 1', [property.id, venue.id])
  const taken = await one<{ seats: number }>(
    c.env.DB,
    `SELECT COALESCE(SUM(party), 0) AS seats FROM dining_reservations
      WHERE property_id = ? AND venue_id = ? AND date = ? AND time = ? AND status IN ('pending','confirmed','seated')`,
    [property.id, venue.id, date, slot],
  )
  if (Number(taken?.seats ?? 0) + party > Number(capacity?.seats ?? 0)) {
    return c.json({ error: 'That sitting is full. Choose another time, or call us for the cellar table.', fieldErrors: { time: 'No table left at this sitting.' } }, 409)
  }

  const table = await one<{ id: string }>(
    c.env.DB,
    `SELECT t.id FROM dining_tables t
      WHERE t.property_id = ? AND t.venue_id = ? AND t.active = 1 AND t.seats >= ?
        AND NOT EXISTS (SELECT 1 FROM dining_reservations d WHERE d.table_id = t.id AND d.date = ? AND d.time = ? AND d.status IN ('pending','confirmed','seated'))
      ORDER BY t.seats LIMIT 1`,
    [property.id, venue.id, party, date, slot],
  )

  const inHouse = await one<{ id: string }>(
    c.env.DB,
    `SELECT res.id FROM reservations res JOIN guests g ON g.id = res.guest_id
      WHERE g.email = ? AND res.status = 'checked_in' LIMIT 1`,
    [String(payload.email).trim().toLowerCase()],
  )
  const ref = reference('TB')
  await run(
    c.env.DB,
    `INSERT INTO dining_reservations (id, property_id, reference, venue_id, table_id, guest_name, guest_email, guest_phone, date, time, party, status, notes, reservation_id, is_demo, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,'confirmed',?,?,0,?)`,
    [
      crypto.randomUUID(), property.id, ref, venue.id, table?.id ?? null, String(payload.name).trim(),
      String(payload.email).trim().toLowerCase(), null, date, slot, party,
      typeof payload.notes === 'string' ? payload.notes : null, inHouse?.id ?? null, nowISO(),
    ],
  )
  await notify(c.env.DB, {
    propertyId: property.id,
    kind: 'dining_reservation',
    title: `Table booked · ${venue.name}`,
    body: `${ref} · ${date} ${slot} · ${party} guests · ${String(payload.name)}`,
    entityType: 'dining_reservation',
    entityId: ref,
    roleScope: 'restaurant,front_desk,manager,owner',
  })
  return c.json({ ok: true, reference: ref, venue: venue.name, table: table?.id ?? null }, 201)
})

publicRoutes.post('/spa', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateTreatment(payload, SPA.times)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)

  const property = await getProperty(c.env.DB)
  const treatment = TREATMENTS.find((t) => t.id === payload.treatment)!
  const date = String(payload.date)
  const time = String(payload.time)
  const start = toMinutes(time)
  const end = start + treatment.minutes

  const therapists = await c.env.DB.prepare('SELECT id, name FROM therapists WHERE property_id = ? AND active = 1 ORDER BY id').bind(property.id).all<{ id: string; name: string }>()
  if (!(therapists.results ?? []).length) return c.json({ error: 'Spa appointments are not open for booking yet.' }, 503)

  const appointments = await c.env.DB.prepare("SELECT therapist_id, time, minutes FROM spa_appointments WHERE property_id = ? AND date = ? AND status IN ('pending','confirmed')").bind(property.id, date).all<{ therapist_id: string; time: string; minutes: number }>()
  const therapist = (therapists.results ?? []).find((t) =>
    !(appointments.results ?? []).some((a) => a.therapist_id === t.id && start < toMinutes(a.time) + a.minutes && end > toMinutes(a.time)),
  ) ?? null
  if (!therapist) {
    return c.json({ error: 'Every therapist is booked at that time. Please choose another slot.', fieldErrors: { time: 'No therapist free.' } }, 409)
  }

  const ref = reference('SP')
  await run(
    c.env.DB,
    `INSERT INTO spa_appointments (id, property_id, reference, treatment_id, treatment_name, therapist_id, guest_name, guest_email, date, time, minutes, price, status, notes, is_demo, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'confirmed',NULL,0,?)`,
    [
      crypto.randomUUID(), property.id, ref, treatment.id, treatment.name, therapist.id,
      String(payload.name).trim(), String(payload.email).trim().toLowerCase(), date, time,
      treatment.minutes, treatment.price, nowISO(),
    ],
  )
  await notify(c.env.DB, {
    propertyId: property.id,
    kind: 'spa_appointment',
    title: `Spa appointment · ${treatment.name}`,
    body: `${ref} · ${date} ${time} · ${therapist.name}`,
    entityType: 'spa_appointment',
    entityId: ref,
    roleScope: 'spa_manager,front_desk,manager,owner',
  })
  return c.json({ ok: true, reference: ref, treatment: treatment.name, therapist: therapist.name }, 201)
})

publicRoutes.post('/experiences', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateExperience(payload)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)
  const experience = EXPERIENCES.find((e) => e.id === payload.experience)!
  const date = String(payload.date)
  const guests = Number(payload.guests)
  const name = String(payload.name).trim()
  const email = String(payload.email).trim().toLowerCase()

  const property = await getProperty(c.env.DB)
  const row = await one<{ id: string; name: string; price: number; price_unit: string; daily_capacity: number }>(
    c.env.DB,
    'SELECT id, name, price, price_unit, daily_capacity FROM experiences WHERE id = ? AND property_id = ? AND active = 1',
    [experience.id, property.id],
  )
  if (!row) return c.json({ error: 'That experience is not available.' }, 404)
  const booked = await one<{ guests: number }>(
    c.env.DB,
    "SELECT COALESCE(SUM(guests), 0) AS guests FROM experience_bookings WHERE experience_id = ? AND date = ? AND status IN ('pending','confirmed')",
    [row.id, date],
  )
  if (Number(booked?.guests ?? 0) + guests > Number(row.daily_capacity)) {
    return c.json({ error: 'This experience is full on that date. Choose another day.', fieldErrors: { date: 'Fully booked.' } }, 409)
  }
  const total = money(Number(row.price) * (row.price_unit === 'guest' ? guests : 1))
  const ref = reference('EX')
  await run(
    c.env.DB,
    `INSERT INTO experience_bookings (id, property_id, reference, experience_id, guest_name, guest_email, date, guests, price, status, notes, is_demo, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,'confirmed',?,0,?)`,
    [crypto.randomUUID(), property.id, ref, row.id, name, email, date, guests, total, typeof payload.notes === 'string' ? payload.notes : null, nowISO()],
  )
  await notify(c.env.DB, {
    propertyId: property.id,
    kind: 'experience_booking',
    title: `Experience requested · ${row.name}`,
    body: `${ref} · ${date} · ${guests} guests · ${name}`,
    entityType: 'experience_booking',
    entityId: ref,
    roleScope: 'spa_manager,front_desk,manager,owner',
  })
  return c.json({ ok: true, reference: ref, total, experience: row.name }, 201)
})

publicRoutes.post('/contact', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateContact(payload, CONTACT.subjects)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)
  const property = await getProperty(c.env.DB)
  const ref = reference('EN')
  await run(c.env.DB, 'INSERT INTO contact_messages (id, name, email, subject, message, created_at) VALUES (?,?,?,?,?,?)', [
    crypto.randomUUID(), String(payload.name).trim(), String(payload.email).trim().toLowerCase(),
    String(payload.subject), String(payload.message).trim(), nowISO(),
  ])
  await notify(c.env.DB, {
    propertyId: property.id,
    kind: 'guest_message',
    title: `Message from ${String(payload.name)}`,
    body: `${ref} · ${String(payload.subject)} · ${String(payload.message).slice(0, 160)}`,
    entityType: 'contact_message',
    entityId: ref,
    roleScope: 'front_desk,manager,owner',
  })
  return c.json({ ok: true, reference: ref }, 201)
})

publicRoutes.post('/subscribe', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return c.json({ error: 'Send a JSON object.' }, 400)
  const fieldErrors = validateSubscribe(payload)
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)
  await run(c.env.DB, 'INSERT OR IGNORE INTO subscribers (email, created_at) VALUES (?, ?)', [String(payload.email).trim().toLowerCase(), nowISO()])
  return c.json({ ok: true }, 201)
})

publicRoutes.get('/dining/venues', (c) => c.json({ venues: VENUES.map((v) => ({ id: v.id, name: v.name, times: v.times, closedDays: v.closedDays })) }))

publicRoutes.get('/spa/availability', async (c) => {
  const date = c.req.query('date')
  if (!date || !parseISO(date)) return c.json({ error: 'Choose a date.' }, 422)
  const property = await getProperty(c.env.DB)
  const appointments = await c.env.DB.prepare("SELECT therapist_id, time, minutes FROM spa_appointments WHERE property_id = ? AND date = ? AND status IN ('pending','confirmed')").bind(property.id, date).all<{ therapist_id: string; time: string; minutes: number }>()
  const therapists = await c.env.DB.prepare('SELECT id FROM therapists WHERE property_id = ? AND active = 1').bind(property.id).all<{ id: string }>()
  const slots = SPA.times.map((time) => {
    const start = toMinutes(time)
    const free = (therapists.results ?? []).filter((t) => {
      return !(appointments.results ?? []).some((a) => a.therapist_id === t.id && start < toMinutes(a.time) + a.minutes && start + 60 > toMinutes(a.time))
    })
    return { time, available: free.length > 0 }
  })
  return c.json({ date, slots })
})
