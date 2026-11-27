import { Hono } from 'hono'

import { eachNight, parseISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { candidateRooms, createBooking, quoteStay, releaseNights } from '../../booking'
import { all, audit, getProperty, money, notify, nowISO, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const reservationRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

reservationRoutes.get('/reservations', requireStaff(['reservations']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const status = c.req.query('status') ?? 'all'
  const q = (c.req.query('q') ?? '').trim()
  const from = c.req.query('from') ?? ''
  const to = c.req.query('to') ?? ''
  const page = Math.max(1, Number(c.req.query('page') ?? 1))
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') ?? 50)))
  const clauses = ['res.property_id = ?']
  const params: (string | number)[] = [property.id]
  if (status !== 'all') {
    clauses.push('res.status = ?')
    params.push(status)
  }
  if (q) {
    clauses.push("(res.reference LIKE ? OR g.email LIKE ? OR (g.first_name || ' ' || g.last_name) LIKE ?)")
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }
  if (from) {
    clauses.push('res.check_out >= ?')
    params.push(from)
  }
  if (to) {
    clauses.push('res.check_in <= ?')
    params.push(to)
  }
  const where = clauses.join(' AND ')
  const total = await one<{ count: number }>(
    db,
    `SELECT COUNT(*) AS count FROM reservations res JOIN guests g ON g.id = res.guest_id WHERE ${where}`,
    params,
  )
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT res.id, res.reference, res.status, res.source, res.check_in, res.check_out, res.adults, res.children,
            res.rate_plan_code, res.room_total, res.tax_total, res.total, res.balance_due, res.payment_status, res.currency,
            res.special_requests, res.arrival_time, res.created_at, res.is_demo,
            g.id AS guest_id, g.first_name || ' ' || g.last_name AS guest, g.email, g.phone,
            rt.name AS room_type, rm.number AS room_number, rr.room_id
       FROM reservations res JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE ${where}
      ORDER BY res.check_in DESC, res.reference
      LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit],
  )
  return c.json({ rows, total: Number(total?.count ?? 0), page, limit })
})

reservationRoutes.get('/reservations/:id', requireStaff(['reservations']), async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const res = await one<Record<string, unknown>>(
    db,
    `SELECT res.*, g.first_name, g.last_name, g.email AS guest_email, g.phone AS guest_phone, g.id AS guest_id,
            rt.name AS room_type_name, rt.slug AS room_slug, rm.number AS room_number, rr.room_id, rr.room_type_id
       FROM reservations res JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE res.id = ?`,
    [id],
  )
  if (!res) return c.json({ error: 'Reservation not found.' }, 404)
  const nights = await all<{ night: string; room_id: string }>(db, 'SELECT night, room_id FROM reservation_nights WHERE reservation_id = ? ORDER BY night', [id])
  const history = await all<Record<string, unknown>>(db, 'SELECT * FROM reservation_status_history WHERE reservation_id = ? ORDER BY created_at', [id])
  const charges = await all<Record<string, unknown>>(db, 'SELECT * FROM folio_charges WHERE folio_id = (SELECT id FROM folios WHERE reservation_id = ?) ORDER BY posted_at', [id])
  const payments = await all<Record<string, unknown>>(db, 'SELECT * FROM payments WHERE reservation_id = ? ORDER BY created_at', [id])
  const requests = await all<Record<string, unknown>>(db, 'SELECT * FROM guest_requests WHERE reservation_id = ? ORDER BY created_at DESC', [id])
  const availableRooms = await candidateRooms(db, String(res.room_type_id ?? ''), String(res.check_in), String(res.check_out), id)
  return c.json({ reservation: res, nights, history, charges, payments, requests, availableRooms })
})

reservationRoutes.post('/reservations', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const result = await createBooking(c.env.DB, {
    roomSlug: String(payload.roomSlug ?? payload.room ?? ''),
    checkIn: String(payload.checkIn),
    checkOut: String(payload.checkOut),
    adults: Number(payload.adults ?? 2),
    children: Number(payload.children ?? 0),
    rateCode: String(payload.rateCode ?? payload.rate ?? 'FLEX'),
    offerCode: typeof payload.offerCode === 'string' ? payload.offerCode : null,
    name: String(payload.name),
    email: String(payload.email),
    phone: typeof payload.phone === 'string' ? payload.phone : undefined,
    requests: typeof payload.requests === 'string' ? payload.requests : undefined,
    arrivalTime: typeof payload.arrivalTime === 'string' ? payload.arrivalTime : undefined,
    source: 'walk_in',
    createdBy: c.get('staff').name,
  })
  if (!result.ok) return c.json({ error: result.error, fieldErrors: result.fieldErrors }, result.status as 409)
  return c.json(result, 201)
})

reservationRoutes.patch('/reservations/:id', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.specialRequests === 'string') {
    sets.push('special_requests = ?')
    params.push(payload.specialRequests)
  }
  if (typeof payload.arrivalTime === 'string') {
    sets.push('arrival_time = ?')
    params.push(payload.arrivalTime)
  }
  if (typeof payload.notes === 'string') {
    sets.push('notes = ?')
    params.push(payload.notes)
  }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  sets.push('updated_at = ?')
  params.push(nowISO())
  params.push(id)
  await run(c.env.DB, `UPDATE reservations SET ${sets.join(', ')} WHERE id = ?`, params)
  const staff = c.get('staff')
  await audit(c.env.DB, staff.propertyId, staff.name, 'reservation.updated', 'reservation', id, JSON.stringify(payload))
  return c.json({ ok: true })
})

reservationRoutes.post('/reservations/:id/status', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const next = String(payload.status ?? '')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const res = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM reservations WHERE id = ? AND property_id = ?', [id, property.id])
  if (!res) return c.json({ error: 'Reservation not found.' }, 404)
  const current = String(res.status)
  const allowed: Record<string, string[]> = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['checked_in', 'cancelled', 'no_show'],
    checked_in: ['checked_out'],
    cancelled: [],
    no_show: [],
    checked_out: [],
  }
  if (!allowed[current]?.includes(next)) {
    return c.json({ error: `Cannot move a ${current} reservation to ${next}.` }, 409)
  }

  if (next === 'checked_in') {
    const rr = await one<{ room_id: string | null }>(c.env.DB, 'SELECT room_id FROM reservation_rooms WHERE reservation_id = ?', [id])
    if (!rr?.room_id) return c.json({ error: 'Assign a room before checking in.' }, 409)
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE reservations SET status='checked_in', checked_in_at=?, updated_at=? WHERE id=?").bind(nowISO(), nowISO(), id),
      c.env.DB.prepare("UPDATE rooms SET status='occupied', updated_at=? WHERE id=?").bind(nowISO(), rr.room_id),
      c.env.DB.prepare('INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, current, next, String(payload.note ?? 'Checked in at front desk.'), staff.name, nowISO()),
    ])
    await notify(c.env.DB, { propertyId: property.id, kind: 'check_in', title: `Checked in · ${res.reference}`, body: `Room ${rr.room_id}.`, entityType: 'reservation', entityId: id, roleScope: 'front_desk,housekeeping,manager,owner' })
  } else if (next === 'checked_out') {
    const rr = await one<{ room_id: string | null }>(c.env.DB, 'SELECT room_id FROM reservation_rooms WHERE reservation_id = ?', [id])
    const now = nowISO()
    const folio = await one<{ id: string }>(c.env.DB, 'SELECT id FROM folios WHERE reservation_id = ?', [id])
    const balance = Number(res.balance_due ?? 0)
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE reservations SET status='checked_out', checked_out_at=?, updated_at=?, balance_due=0 WHERE id=?").bind(now, now, id),
      c.env.DB.prepare("UPDATE rooms SET status='vacant', housekeeping='dirty', updated_at=? WHERE id=?").bind(now, rr?.room_id ?? ''),
      ...(folio ? [c.env.DB.prepare("UPDATE folios SET status='closed', closed_at=? WHERE id=?").bind(now, folio.id)] : []),
      c.env.DB.prepare('INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, current, next, String(payload.note ?? 'Checked out.'), staff.name, now),
    ])
    if (rr?.room_id) {
      await run(c.env.DB, `INSERT INTO housekeeping_tasks (id, property_id, room_id, reservation_id, kind, priority, status, notes, created_at)
        VALUES (?,?,?,?,?,?,?,?,?)`, [crypto.randomUUID(), property.id, rr.room_id, id, 'checkout_clean', 'high', 'pending', 'Turnover cleaning after checkout.', now])
    }
    await notify(c.env.DB, { propertyId: property.id, kind: 'check_out', title: `Checked out · ${res.reference}`, body: `Room ${rr?.room_id ?? ''}. Balance ${balance.toFixed(2)}.`, entityType: 'reservation', entityId: id, roleScope: 'front_desk,finance,manager,owner' })
  } else if (next === 'cancelled') {
    await releaseNights(c.env.DB, id)
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE reservations SET status='cancelled', cancelled_at=?, updated_at=?, balance_due=0, cancellation_reason=? WHERE id=?").bind(nowISO(), nowISO(), String(payload.reason ?? 'Cancelled by staff.'), id),
      c.env.DB.prepare('UPDATE reservation_rooms SET room_id = NULL WHERE reservation_id = ?').bind(id),
      c.env.DB.prepare('INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, current, next, String(payload.note ?? payload.reason ?? 'Cancelled.'), staff.name, nowISO()),
    ])
    await notify(c.env.DB, { propertyId: property.id, kind: 'reservation_cancelled', title: `Cancelled · ${res.reference}`, body: String(payload.reason ?? ''), entityType: 'reservation', entityId: id, roleScope: 'front_desk,reservation_manager,finance,manager,owner' })
  } else if (next === 'no_show') {
    await releaseNights(c.env.DB, id)
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE reservations SET status='no_show', updated_at=? WHERE id=?").bind(nowISO(), id),
      c.env.DB.prepare('INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, current, next, String(payload.note ?? 'Marked no-show.'), staff.name, nowISO()),
    ])
  } else {
    await run(c.env.DB, "UPDATE reservations SET status=?, updated_at=? WHERE id=?", [next, nowISO(), id])
    await run(c.env.DB, 'INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)', [crypto.randomUUID(), id, current, next, String(payload.note ?? ''), staff.name, nowISO()])
  }
  if (next === 'confirmed') {
    await run(c.env.DB, 'UPDATE reservations SET confirmed_at = COALESCE(confirmed_at, ?), updated_at = ? WHERE id = ?', [nowISO(), nowISO(), id])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, `reservation.${next}`, 'reservation', id, String(res.reference))
  return c.json({ ok: true, status: next })
})

reservationRoutes.post('/reservations/:id/assign', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const roomId = String(payload.roomId ?? '')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const res = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM reservations WHERE id = ? AND property_id = ?', [id, property.id])
  if (!res) return c.json({ error: 'Reservation not found.' }, 404)
  const room = await one<{ id: string; number: string; room_type_id: string }>(c.env.DB, 'SELECT id, number, room_type_id FROM rooms WHERE id = ? AND property_id = ?', [roomId, property.id])
  if (!room) return c.json({ error: 'Room not found.' }, 404)
  const rr = await one<{ room_type_id: string }>(c.env.DB, 'SELECT room_type_id FROM reservation_rooms WHERE reservation_id = ?', [id])
  if (!rr || rr.room_type_id !== room.room_type_id) return c.json({ error: 'That room is a different category.' }, 409)
  const nights = await all<{ night: string }>(c.env.DB, 'SELECT night FROM reservation_nights WHERE reservation_id = ?', [id])
  // free check
  const conflict = await one<{ count: number }>(
    c.env.DB,
    `SELECT COUNT(*) AS count FROM reservation_nights n WHERE n.room_id = ? AND n.night IN (${nights.map(() => '?').join(',') || "''"})`,
    [roomId, ...nights.map((n) => n.night)],
  )
  const block = await one<{ count: number }>(
    c.env.DB,
    `SELECT COUNT(*) AS count FROM room_blocks b WHERE b.room_id = ? AND b.status='active' AND b.from_date < ? AND b.to_date > ?`,
    [roomId, String(res.check_out), String(res.check_in)],
  )
  if (Number(conflict?.count ?? 0) > 0 || Number(block?.count ?? 0) > 0) {
    return c.json({ error: 'That room is not free for every night of this stay.' }, 409)
  }
  const statements = [
    c.env.DB.prepare('DELETE FROM reservation_nights WHERE reservation_id = ?').bind(id),
    ...nights.map((n) => c.env.DB.prepare('INSERT INTO reservation_nights (room_id, night, reservation_id) VALUES (?,?,?)').bind(roomId, n.night, id)),
    c.env.DB.prepare('UPDATE reservation_rooms SET room_id = ? WHERE reservation_id = ?').bind(roomId, id),
  ]
  try {
    await c.env.DB.batch(statements)
  } catch {
    return c.json({ error: 'That room was just taken. Try another.' }, 409)
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'reservation.room_assigned', 'reservation', id, `Room ${room.number}`)
  await notify(c.env.DB, { propertyId: property.id, kind: 'room_assigned', title: `Room ${room.number} assigned`, body: String(res.reference), entityType: 'reservation', entityId: id, roleScope: 'front_desk,housekeeping,manager,owner' })
  return c.json({ ok: true, roomNumber: room.number })
})

reservationRoutes.post('/reservations/:id/extend', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const newCheckOut = String(payload.checkOut ?? '')
  if (!parseISO(newCheckOut)) return c.json({ error: 'Choose a valid departure date.' }, 422)
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const res = await one<Record<string, unknown>>(c.env.DB, 'SELECT * FROM reservations WHERE id = ? AND property_id = ?', [id, property.id])
  if (!res) return c.json({ error: 'Reservation not found.' }, 404)
  if (newCheckOut <= String(res.check_out)) return c.json({ error: 'New departure must be later than the current one.' }, 422)
  const rr = await one<{ room_id: string | null; room_type_id: string; rate_plan_code: string }>(c.env.DB, 'SELECT room_id, room_type_id, rate_plan_code FROM reservation_rooms WHERE reservation_id = ?', [id])
  if (!rr?.room_id) return c.json({ error: 'No room assigned yet.' }, 409)
  const rt = await one<{ slug: string }>(c.env.DB, 'SELECT slug FROM room_types WHERE id = ?', [rr.room_type_id])
  if (!rt) return c.json({ error: 'Room type missing.' }, 404)
  const quote = await quoteStay(c.env.DB, { roomSlug: rt.slug, checkIn: String(res.check_in), checkOut: newCheckOut, adults: Number(res.adults), children: Number(res.children), rateCode: String(res.rate_plan_code) })
  if (!quote) return c.json({ error: 'Could not price the extension.' }, 422)
  const addedNights = eachNight(String(res.check_out), newCheckOut)
  const free = await candidateRooms(c.env.DB, rr.room_type_id, String(res.check_out), newCheckOut)
  if (!free.some((r) => r.id === rr.room_id)) {
    return c.json({ error: 'The room is not free for the extra nights.' }, 409)
  }
  const delta = money(quote.total - Number(res.total))
  const now = nowISO()
  const statements = [
    ...addedNights.map((night) => c.env.DB.prepare('INSERT INTO reservation_nights (room_id, night, reservation_id) VALUES (?,?,?)').bind(rr.room_id, night, id)),
    c.env.DB.prepare('UPDATE reservations SET check_out=?, room_total=?, tax_total=?, total=?, balance_due=balance_due+?, updated_at=? WHERE id=?').bind(newCheckOut, quote.roomTotal, quote.cityTax, quote.total, delta, now, id),
    c.env.DB.prepare('UPDATE reservation_rooms SET nights=?, line_total=? WHERE reservation_id=?').bind(quote.nights, quote.roomTotal, id),
    c.env.DB.prepare('INSERT INTO folio_charges (id,folio_id,description,department,quantity,unit_price,amount,tax_rate,posted_by,posted_at) SELECT ?,id,?,\'rooms\',?,?,?,? ,?,? FROM folios WHERE reservation_id=?').bind(crypto.randomUUID(), `Stay extension · ${addedNights.length} nights`, addedNights.length, money(delta / Math.max(1, addedNights.length)), delta, property.tax_rate, staff.name, now, id),
    c.env.DB.prepare('INSERT INTO reservation_status_history (id,reservation_id,from_status,to_status,note,actor,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), id, String(res.status), String(res.status), `Extended to ${newCheckOut}.`, staff.name, now),
  ]
  try {
    await c.env.DB.batch(statements)
  } catch {
    return c.json({ error: 'Those nights were just taken. Try again.' }, 409)
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'reservation.extended', 'reservation', id, `${res.check_out} -> ${newCheckOut}`)
  return c.json({ ok: true, total: quote.total, delta })
})
