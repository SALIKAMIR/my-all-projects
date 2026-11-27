import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, one, reference as newReference, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const venueRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

/* ------------------------------- parking ------------------------------- */

venueRoutes.get('/parking', requireStaff(['reservations']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const bays = await all<Record<string, any>>(db, 'SELECT * FROM parking_bays WHERE property_id = ? ORDER BY level DESC, code', [property.id])
  const sessions = await all<Record<string, any>>(
    db,
    `SELECT s.*, b.code AS bay_code, b.kind, b.rate_per_hour
       FROM parking_sessions s JOIN parking_bays b ON b.id = s.bay_id
      WHERE s.property_id = ? AND (s.status = 'active' OR date(s.arrived_at, 'localtime') = date('now', 'localtime'))
      ORDER BY s.arrived_at DESC`,
    [property.id],
  )
  const active = sessions.filter((s) => s.status === 'active')
  const summary = {
    bays: bays.length,
    free: bays.filter((b) => b.status === 'free').length,
    occupied: bays.filter((b) => b.status === 'occupied').length,
    reserved: bays.filter((b) => b.status === 'reserved').length,
    blocked: bays.filter((b) => b.status === 'blocked').length,
    ev: bays.filter((b) => b.kind === 'ev').length,
    activeVehicles: active.length,
    revenueToday: sessions.filter((s) => s.status === 'closed').reduce((sum, s) => sum + Number(s.amount ?? 0), 0),
  }
  return c.json({ bays, sessions, summary })
})

venueRoutes.post('/parking/sessions', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const bayId = String(payload.bayId ?? '')
  const plate = String(payload.plate ?? '').trim().toUpperCase()
  if (!bayId || !plate) return c.json({ error: 'Choose a bay and enter the registration plate.' }, 422)
  const bay = await one<Record<string, any>>(c.env.DB, 'SELECT * FROM parking_bays WHERE id = ? AND property_id = ?', [bayId, staff.propertyId])
  if (!bay) return c.json({ error: 'That bay does not exist.' }, 404)
  if (bay.status === 'occupied') return c.json({ error: 'That bay is already occupied.' }, 409)
  if (bay.status === 'blocked') return c.json({ error: 'That bay is blocked for maintenance.' }, 409)
  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    `INSERT INTO parking_sessions (id, property_id, bay_id, reference, plate, guest_name, vehicle, arrived_at, status, created_at)
     VALUES (?,?,?,?,?,?,?,?,'active',?)`,
    [id, staff.propertyId, bayId, newReference('PK'), plate, String(payload.guestName ?? '') || null, String(payload.vehicle ?? '') || null, nowISO(), nowISO()],
  )
  await run(c.env.DB, "UPDATE parking_bays SET status = 'occupied' WHERE id = ?", [bayId])
  await audit(c.env.DB, staff.propertyId, staff.name, 'parking.checked_in', 'parking_session', id, `${plate} · bay ${bay.code}`)
  return c.json({ ok: true, id })
})

venueRoutes.patch('/parking/sessions/:id', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  if (payload.status !== 'closed') return c.json({ error: 'Only closing a parking session is supported.' }, 422)
  const staff = c.get('staff')
  const id = c.req.param('id')
  const session = await one<Record<string, any>>(
    c.env.DB,
    `SELECT s.*, b.rate_per_hour, b.code AS bay_code
       FROM parking_sessions s JOIN parking_bays b ON b.id = s.bay_id
      WHERE s.id = ? AND s.property_id = ?`,
    [id, staff.propertyId],
  )
  if (!session) return c.json({ error: 'That parking session does not exist.' }, 404)
  if (session.status !== 'active') return c.json({ error: 'That session has already been closed.' }, 409)
  const arrived = Date.parse(String(session.arrived_at))
  const hours = Math.max(1, Math.ceil((Date.now() - (Number.isFinite(arrived) ? arrived : Date.now())) / 3_600_000))
  const amount = Math.round(hours * Number(session.rate_per_hour) * 100) / 100
  await run(c.env.DB, "UPDATE parking_sessions SET status = 'closed', departed_at = ?, amount = ? WHERE id = ?", [nowISO(), amount, id])
  await run(c.env.DB, "UPDATE parking_bays SET status = 'free' WHERE id = ?", [session.bay_id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'parking.checked_out', 'parking_session', id, `${hours} h · ${amount}`)
  return c.json({ ok: true, hours, amount })
})

venueRoutes.patch('/parking/bays/:id', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const status = String(payload.status ?? '')
  if (!['free', 'reserved', 'blocked'].includes(status)) return c.json({ error: 'Bay status must be free, reserved or blocked.' }, 422)
  const bay = await one<Record<string, any>>(c.env.DB, 'SELECT * FROM parking_bays WHERE id = ? AND property_id = ?', [c.req.param('id'), staff.propertyId])
  if (!bay) return c.json({ error: 'That bay does not exist.' }, 404)
  if (bay.status === 'occupied') return c.json({ error: 'Check the vehicle out before changing this bay.' }, 409)
  await run(c.env.DB, 'UPDATE parking_bays SET status = ? WHERE id = ?', [status, bay.id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'parking.bay_updated', 'parking_bay', String(bay.id), status)
  return c.json({ ok: true })
})

/* ----------------------------- entertainment ---------------------------- */

const EVENT_STATUSES = ['scheduled', 'doors', 'live', 'sold_out', 'completed', 'cancelled']

venueRoutes.get('/entertainment', requireStaff(['spa']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const events = await all<Record<string, any>>(db, 'SELECT * FROM entertainment_events WHERE property_id = ? ORDER BY starts_at ASC', [property.id])
  return c.json({ events })
})

venueRoutes.post('/entertainment/events', requireStaff(['spa']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const title = String(payload.title ?? '').trim()
  const startsAt = String(payload.startsAt ?? '').trim()
  if (!title || !startsAt) return c.json({ error: 'A title and start time are required.' }, 422)
  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    `INSERT INTO entertainment_events (id, property_id, title, kind, venue, starts_at, doors_at, duration_minutes, capacity, tickets_sold, price, host, status, description, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'scheduled',?,?)`,
    [
      id,
      staff.propertyId,
      title,
      String(payload.kind ?? 'Live music'),
      String(payload.venue ?? 'The Fireside Lounge'),
      startsAt,
      payload.doorsAt ? String(payload.doorsAt) : null,
      Number(payload.durationMinutes ?? 90),
      Math.max(1, Number(payload.capacity ?? 60)),
      0,
      Math.max(0, Number(payload.price ?? 0)),
      String(payload.host ?? '') || null,
      String(payload.description ?? '') || null,
      nowISO(),
    ],
  )
  await audit(c.env.DB, staff.propertyId, staff.name, 'entertainment.created', 'entertainment_event', id, title)
  return c.json({ ok: true, id })
})

venueRoutes.patch('/entertainment/events/:id', requireStaff(['spa']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const id = c.req.param('id')
  const event = await one<Record<string, any>>(c.env.DB, 'SELECT * FROM entertainment_events WHERE id = ? AND property_id = ?', [id, staff.propertyId])
  if (!event) return c.json({ error: 'That event does not exist.' }, 404)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.status === 'string') {
    if (!EVENT_STATUSES.includes(payload.status)) return c.json({ error: 'Unknown event status.' }, 422)
    sets.push('status = ?')
    params.push(payload.status)
  }
  if (typeof payload.ticketsSold === 'number') {
    sets.push('tickets_sold = ?')
    params.push(Math.max(0, Math.min(Number(event.capacity), Math.round(payload.ticketsSold))))
  }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE entertainment_events SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'entertainment.updated', 'entertainment_event', id, null)
  return c.json({ ok: true })
})

venueRoutes.post('/entertainment/events/:id/sell', requireStaff(['spa']), async (c) => {
  const payload = await body(c.req.raw)
  const staff = c.get('staff')
  const id = c.req.param('id')
  const event = await one<Record<string, any>>(c.env.DB, 'SELECT * FROM entertainment_events WHERE id = ? AND property_id = ?', [id, staff.propertyId])
  if (!event) return c.json({ error: 'That event does not exist.' }, 404)
  if (['completed', 'cancelled'].includes(String(event.status))) return c.json({ error: 'That event is closed for sales.' }, 409)
  const quantity = Math.max(1, Math.min(50, Math.round(Number(payload?.quantity ?? 1))))
  const sold = Math.min(Number(event.capacity), Number(event.tickets_sold) + quantity)
  const status = sold >= Number(event.capacity) ? 'sold_out' : event.status
  await run(c.env.DB, 'UPDATE entertainment_events SET tickets_sold = ?, status = ? WHERE id = ?', [sold, status, id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'entertainment.sold', 'entertainment_event', id, `${quantity} ticket(s)`)
  return c.json({ ok: true, ticketsSold: sold, status })
})
