import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'

import { addDays, eachNight, nightsBetween, parseISO, todayISO } from '../../../../shared/dates'
import { clearGuestCookie, GUEST_COOKIE, setGuestCookie } from '../auth'
import { audit, money, notify, nowISO, one, run, token, type Env } from '../db'
import { candidateRooms, quoteStay } from '../booking'
import { badJson, body } from '../http'

export const guestRoutes = new Hono<{ Bindings: Env }>()

export type GuestRow = {
  id: string
  property_id: string
  first_name: string
  last_name: string
  email: string
  phone: string | null
  loyalty_tier: string
  preferences_json: string | null
  dietary: string | null
}

async function readGuest(db: D1Database, value: string | undefined) {
  if (!value) return null
  return one<GuestRow>(
    db,
    `SELECT g.* FROM guest_sessions s JOIN guests g ON g.id = s.guest_id WHERE s.token = ? AND s.expires_at > ?`,
    [value, nowISO()],
  )
}

type ReservationRow = {
  id: string
  reference: string
  status: string
  check_in: string
  check_out: string
  adults: number
  children: number
  rate_plan_code: string
  room_type_name: string | null
  room_slug: string | null
  room_number: string | null
  room_total: number
  tax_total: number
  total: number
  balance_due: number
  payment_status: string
  currency: string
  special_requests: string | null
  is_demo: number
  refundable: number | null
  cancellation_days: number | null
  in_time: string | null
  out_time: string | null
}

const RESERVATION_SELECT = `
  SELECT res.id, res.reference, res.status, res.check_in, res.check_out, res.adults, res.children,
         res.rate_plan_code, res.room_total, res.tax_total, res.total, res.balance_due,
         res.payment_status, res.currency, res.special_requests, res.is_demo,
         rt.name AS room_type_name, rt.slug AS room_slug, rm.number AS room_number,
         rp.refundable, rp.cancellation_days,
         p.check_in_time AS in_time, p.check_out_time AS out_time
    FROM reservations res
    LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
    LEFT JOIN room_types rt ON rt.id = rr.room_type_id
    LEFT JOIN rooms rm ON rm.id = rr.room_id
    LEFT JOIN rate_plans rp ON rp.code = res.rate_plan_code AND rp.property_id = res.property_id
    JOIN properties p ON p.id = res.property_id`

function decorate(row: ReservationRow) {
  const today = todayISO()
  const cancellationDays = Number(row.cancellation_days ?? 7)
  const deadline = addDays(row.check_in, -cancellationDays)
  const active = row.status === 'confirmed' || row.status === 'pending'
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    checkIn: row.check_in,
    checkOut: row.check_out,
    nights: nightsBetween(row.check_in, row.check_out),
    adults: Number(row.adults),
    children: Number(row.children),
    ratePlanCode: row.rate_plan_code,
    roomType: row.room_type_name,
    roomSlug: row.room_slug,
    roomNumber: row.room_number,
    roomTotal: Number(row.room_total),
    taxTotal: Number(row.tax_total),
    total: Number(row.total),
    balanceDue: Number(row.balance_due),
    paymentStatus: row.payment_status,
    currency: row.currency,
    specialRequests: row.special_requests,
    isSample: Number(row.is_demo) === 1,
    refundable: Number(row.refundable ?? 0) === 1,
    cancellationDays,
    cancellationDeadline: deadline,
    canCancel: active && today <= deadline && (Number(row.refundable ?? 0) === 1 || row.status === 'pending'),
    canModify: active && Number(row.refundable ?? 0) === 1 && today <= deadline,
    checkInTime: row.in_time,
    checkOutTime: row.out_time,
  }
}

async function loadReservations(db: D1Database, guestId: string) {
  const rows = await db.prepare(`${RESERVATION_SELECT} WHERE res.guest_id = ? ORDER BY res.check_in DESC`).bind(guestId).all<ReservationRow>()
  return (rows.results ?? []).map(decorate)
}

guestRoutes.post('/session', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const reference = String(payload.reference ?? '').trim().toUpperCase()
  const email = String(payload.email ?? '').trim().toLowerCase()
  if (!reference || !email) return c.json({ error: 'Enter your reference and the email used to book.' }, 422)
  const row = await one<GuestRow>(
    c.env.DB,
    `SELECT g.* FROM reservations res JOIN guests g ON g.id = res.guest_id WHERE res.reference = ? AND lower(g.email) = ?`,
    [reference, email],
  )
  // Deliberately the same message for unknown reference and wrong email: a
  // reference alone must never reveal a reservation.
  if (!row) return c.json({ error: 'We could not match that reference and email. Check the confirmation and try again.' }, 404)
  const value = token(32)
  await run(c.env.DB, 'INSERT INTO guest_sessions (token, guest_id, expires_at, created_at) VALUES (?,?,?,?)', [
    value,
    row.id,
    new Date(Date.now() + 30 * 24 * 3_600_000).toISOString(),
    nowISO(),
  ])
  setGuestCookie(c, value)
  return c.json({ ok: true, guest: { firstName: row.first_name, lastName: row.last_name, email: row.email } })
})

guestRoutes.post('/logout', (c) => {
  clearGuestCookie(c)
  return c.json({ ok: true })
})

guestRoutes.get('/me', async (c) => {
  const guest = await readGuest(c.env.DB, getCookie(c, GUEST_COOKIE))
  if (!guest) return c.json({ error: 'Sign in with your booking reference.', signedOut: true }, 401)

  const reservations = await loadReservations(c.env.DB, guest.id)
  const invoices = await c.env.DB.prepare(
    `SELECT i.id, i.number, i.total, i.amount_paid, i.balance, i.status, i.issued_at, i.tax_note, res.reference
       FROM invoices i JOIN reservations res ON res.id = i.reservation_id
      WHERE res.guest_id = ? ORDER BY i.created_at DESC`,
  ).bind(guest.id).all<Record<string, unknown>>()
  const requests = await c.env.DB.prepare(
    'SELECT id, kind, message, status, created_at FROM guest_requests WHERE guest_id = ? ORDER BY created_at DESC LIMIT 20',
  ).bind(guest.id).all<Record<string, unknown>>()
  const dining = await c.env.DB.prepare(
    "SELECT reference, venue_id, date, time, party, status FROM dining_reservations WHERE lower(guest_email) = ? AND status <> 'cancelled' ORDER BY date DESC LIMIT 20",
  ).bind(guest.email.toLowerCase()).all<Record<string, unknown>>()
  const spa = await c.env.DB.prepare(
    "SELECT reference, treatment_name, date, time, minutes, price, status FROM spa_appointments WHERE lower(guest_email) = ? AND status <> 'cancelled' ORDER BY date DESC LIMIT 20",
  ).bind(guest.email.toLowerCase()).all<Record<string, unknown>>()
  const experiences = await c.env.DB.prepare(
    "SELECT reference, experience_id, date, guests, price, status FROM experience_bookings WHERE lower(guest_email) = ? AND status <> 'cancelled' ORDER BY date DESC LIMIT 20",
  ).bind(guest.email.toLowerCase()).all<Record<string, unknown>>()

  return c.json({
    guest: {
      firstName: guest.first_name,
      lastName: guest.last_name,
      email: guest.email,
      phone: guest.phone,
      loyaltyTier: guest.loyalty_tier,
      dietary: guest.dietary,
      preferences: guest.preferences_json ? JSON.parse(guest.preferences_json) : {},
    },
    reservations,
    invoices: invoices.results ?? [],
    requests: requests.results ?? [],
    dining: dining.results ?? [],
    spa: spa.results ?? [],
    experiences: experiences.results ?? [],
  })
})

guestRoutes.post('/reservations/:id/cancel', async (c) => {
  const guest = await readGuest(c.env.DB, getCookie(c, GUEST_COOKIE))
  if (!guest) return c.json({ error: 'Sign in with your booking reference.' }, 401)
  const row = await one<ReservationRow & { guest_id: string; property_id: string }>(
    c.env.DB,
    `SELECT res.*, rp.refundable, rp.cancellation_days FROM reservations res
       LEFT JOIN rate_plans rp ON rp.code = res.rate_plan_code AND rp.property_id = res.property_id
      WHERE res.id = ? AND res.guest_id = ?`,
    [c.req.param('id'), guest.id],
  )
  if (!row) return c.json({ error: 'Reservation not found.' }, 404)
  if (!['confirmed', 'pending'].includes(row.status)) return c.json({ error: 'This reservation can no longer be cancelled online.' }, 409)
  const deadline = addDays(row.check_in, -Number(row.cancellation_days ?? 7))
  if (todayISO() > deadline) return c.json({ error: `The free cancellation window closed on ${deadline}. Please call reception.` }, 409)
  if (Number(row.refundable ?? 0) !== 1 && row.status !== 'pending') {
    return c.json({ error: 'This rate is not refundable. Please call reception and we will try to help.' }, 409)
  }

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE reservations SET status = 'cancelled', cancelled_at = ?, updated_at = ?, balance_due = 0, cancellation_reason = 'Cancelled by guest in the portal' WHERE id = ?").bind(nowISO(), nowISO(), row.id),
    c.env.DB.prepare('DELETE FROM reservation_nights WHERE reservation_id = ?').bind(row.id),
    c.env.DB.prepare('UPDATE reservation_rooms SET room_id = NULL WHERE reservation_id = ?').bind(row.id),
    c.env.DB.prepare('INSERT INTO reservation_status_history (id, reservation_id, from_status, to_status, note, actor, created_at) VALUES (?,?,?,?,?,?,?)').bind(
      crypto.randomUUID(), row.id, row.status, 'cancelled', 'Cancelled by the guest in the portal.', 'Guest portal', nowISO(),
    ),
  ])
  await notify(c.env.DB, {
    propertyId: guest.property_id,
    kind: 'reservation_cancelled',
    title: `Guest cancelled ${row.reference}`,
    body: `${row.check_in} → ${row.check_out}. Nights released; check refunds before settling.`,
    entityType: 'reservation',
    entityId: row.id,
    roleScope: 'front_desk,reservation_manager,finance,manager,owner',
  })
  await audit(c.env.DB, guest.property_id, `Guest ${guest.email}`, 'reservation.cancelled', 'reservation', row.id, row.reference)
  return c.json({ ok: true })
})

guestRoutes.post('/reservations/:id/modify', async (c) => {
  const guest = await readGuest(c.env.DB, getCookie(c, GUEST_COOKIE))
  if (!guest) return c.json({ error: 'Sign in with your booking reference.' }, 401)
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const checkIn = String(payload.checkIn ?? '')
  const checkOut = String(payload.checkOut ?? '')
  if (!parseISO(checkIn) || !parseISO(checkOut) || nightsBetween(checkIn, checkOut) < 1) {
    return c.json({ error: 'Choose valid arrival and departure dates.', fieldErrors: { checkOut: 'Departure must be after arrival.' } }, 422)
  }
  if (checkIn < todayISO()) return c.json({ error: 'Arrival cannot be in the past.' }, 422)

  const row = await one<ReservationRow & { guest_id: string; property_id: string; room_type_id: string }>(
    c.env.DB,
    `SELECT res.*, rr.room_type_id, rt.slug AS room_slug, rp.refundable, rp.cancellation_days
       FROM reservations res
       JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       LEFT JOIN rate_plans rp ON rp.code = res.rate_plan_code AND rp.property_id = res.property_id
      WHERE res.id = ? AND res.guest_id = ?`,
    [c.req.param('id'), guest.id],
  )
  if (!row) return c.json({ error: 'Reservation not found.' }, 404)
  if (row.status !== 'confirmed') return c.json({ error: 'Only confirmed reservations can be changed online.' }, 409)
  if (Number(row.refundable ?? 0) !== 1) return c.json({ error: 'This rate cannot be changed online. Please call reception.' }, 409)
  if (todayISO() > addDays(row.check_in, -Number(row.cancellation_days ?? 7))) {
    return c.json({ error: 'The change window has closed. Please call reception.' }, 409)
  }
  if (!row.room_slug) return c.json({ error: 'We could not reprice this reservation. Please call reception.' }, 422)

  const quote = await quoteStay(c.env.DB, {
    roomSlug: row.room_slug,
    checkIn,
    checkOut,
    adults: Number(row.adults),
    children: Number(row.children),
    rateCode: row.rate_plan_code,
  })
  if (!quote) return c.json({ error: 'We could not price the new dates.' }, 422)
  if (quote.closedNights.length) return c.json({ error: 'The room is closed for sale on one of those nights.' }, 409)
  if (quote.nights < quote.minNights) return c.json({ error: `This rate needs at least ${quote.minNights} nights.` }, 422)

  const rooms = await candidateRooms(c.env.DB, row.room_type_id, checkIn, checkOut, row.id)
  const room = rooms[0]
  if (!room) return c.json({ error: 'The room is not available on those dates. Please choose other dates.' }, 409)

  const delta = money(quote.total - Number(row.total))
  const paid = await one<{ paid: number }>(
    c.env.DB,
    "SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE reservation_id = ? AND status IN ('recorded','simulated')",
    [row.id],
  )
  const balance = money(quote.total - Number(paid?.paid ?? 0))
  const now = nowISO()
  const nights = eachNight(checkIn, checkOut)

  const statements = [
    c.env.DB.prepare('DELETE FROM reservation_nights WHERE reservation_id = ?').bind(row.id),
    ...nights.map((night) => c.env.DB.prepare('INSERT INTO reservation_nights (room_id, night, reservation_id) VALUES (?,?,?)').bind(room.id, night, row.id)),
    c.env.DB.prepare(
      'UPDATE reservations SET check_in = ?, check_out = ?, room_total = ?, tax_total = ?, total = ?, balance_due = ?, updated_at = ? WHERE id = ?',
    ).bind(checkIn, checkOut, quote.roomTotal, quote.cityTax, quote.total, balance, now, row.id),
    c.env.DB.prepare('UPDATE reservation_rooms SET room_id = ?, nightly_rate = ?, nights = ?, line_total = ? WHERE reservation_id = ?').bind(
      room.id, money(quote.roomTotal / quote.nights), quote.nights, quote.roomTotal, row.id,
    ),
    c.env.DB.prepare(
      `INSERT INTO reservation_status_history (id, reservation_id, from_status, to_status, note, actor, created_at) VALUES (?,?,?,?,?,?,?)`,
    ).bind(crypto.randomUUID(), row.id, row.status, row.status, `Guest changed dates to ${checkIn} → ${checkOut}.`, 'Guest portal', now),
    c.env.DB.prepare(
      `INSERT INTO folio_charges (id, folio_id, description, department, quantity, unit_price, amount, tax_rate, posted_by, posted_at)
       SELECT ?, id, ?, 'rooms', 1, ?, ?, 0, 'Guest portal', ? FROM folios WHERE reservation_id = ?`,
    ).bind(crypto.randomUUID(), `Rate adjustment · dates changed to ${checkIn} → ${checkOut}`, delta, delta, now, row.id),
  ]

  try {
    await c.env.DB.batch(statements)
  } catch {
    return c.json({ error: 'Those dates were just taken. Please try another room or dates.' }, 409)
  }

  await notify(c.env.DB, {
    propertyId: guest.property_id,
    kind: 'reservation_modified',
    title: `${row.reference} dates changed`,
    body: `Now ${checkIn} → ${checkOut}, room ${room.number}. Difference ${delta >= 0 ? '+' : ''}${delta.toFixed(2)}.`,
    entityType: 'reservation',
    entityId: row.id,
    roleScope: 'front_desk,reservation_manager,finance,manager,owner',
  })
  await audit(c.env.DB, guest.property_id, `Guest ${guest.email}`, 'reservation.modified', 'reservation', row.id, `${checkIn} → ${checkOut}`)
  return c.json({ ok: true, total: quote.total, balanceDue: balance, roomNumber: room.number })
})

guestRoutes.post('/requests', async (c) => {
  const guest = await readGuest(c.env.DB, getCookie(c, GUEST_COOKIE))
  if (!guest) return c.json({ error: 'Sign in with your booking reference.' }, 401)
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const message = String(payload.message ?? '').trim()
  if (message.length < 3) return c.json({ error: 'Tell us what you need.', fieldErrors: { message: 'A little more detail, please.' } }, 422)
  if (message.length > 500) return c.json({ error: 'Keep the request under 500 characters.' }, 422)
  const active = await one<{ id: string }>(
    c.env.DB,
    "SELECT id FROM reservations WHERE guest_id = ? AND status IN ('checked_in','confirmed') ORDER BY check_in LIMIT 1",
    [guest.id],
  )
  await run(c.env.DB, 'INSERT INTO guest_requests (id, property_id, reservation_id, guest_id, kind, message, status, created_at) VALUES (?,?,?,?,?,?,?,?)', [
    crypto.randomUUID(), guest.property_id, active?.id ?? null, guest.id,
    String(payload.kind ?? 'service'), message, 'open', nowISO(),
  ])
  await notify(c.env.DB, {
    propertyId: guest.property_id,
    kind: 'guest_request',
    title: `Request from ${guest.first_name} ${guest.last_name}`,
    body: message.slice(0, 200),
    entityType: 'guest_request',
    entityId: active?.id ?? guest.id,
    roleScope: 'front_desk,housekeeping,housekeeping_manager,manager,owner',
  })
  return c.json({ ok: true }, 201)
})

guestRoutes.get('/invoices/:id', async (c) => {
  const guest = await readGuest(c.env.DB, getCookie(c, GUEST_COOKIE))
  if (!guest) return c.json({ error: 'Sign in with your booking reference.' }, 401)
  const invoice = await one<Record<string, unknown>>(
    c.env.DB,
    `SELECT i.* FROM invoices i JOIN reservations res ON res.id = i.reservation_id WHERE i.id = ? AND res.guest_id = ?`,
    [c.req.param('id'), guest.id],
  )
  if (!invoice) return c.json({ error: 'Invoice not found.' }, 404)
  const items = await c.env.DB.prepare('SELECT description, quantity, unit_price, amount, tax_rate FROM invoice_items WHERE invoice_id = ?').bind(String(invoice.id)).all<Record<string, unknown>>()
  return c.json({ invoice, items: items.results ?? [] })
})
