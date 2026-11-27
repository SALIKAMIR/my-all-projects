import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const guestRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

guestRoutes.get('/guests', requireStaff(['guests']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const q = (c.req.query('q') ?? '').trim()
  const clauses = ['g.property_id = ?']
  const params: (string | number)[] = [property.id]
  if (q) {
    clauses.push("(g.first_name || ' ' || g.last_name LIKE ? OR g.email LIKE ? OR g.phone LIKE ?)")
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT g.*,
            (SELECT COUNT(*) FROM reservations r WHERE r.guest_id = g.id AND r.status <> 'cancelled') AS stay_count,
            (SELECT MAX(check_in) FROM reservations r WHERE r.guest_id = g.id) AS last_stay,
            (SELECT reference FROM reservations r WHERE r.guest_id = g.id ORDER BY check_in DESC LIMIT 1) AS last_reference,
            (SELECT adults + children FROM reservations r WHERE r.guest_id = g.id ORDER BY check_in DESC LIMIT 1) AS last_guests,
            (SELECT total FROM reservations r WHERE r.guest_id = g.id ORDER BY check_in DESC LIMIT 1) AS last_total,
            (SELECT rt.name FROM reservations r JOIN reservation_rooms rr ON rr.reservation_id = r.id JOIN room_types rt ON rt.id = rr.room_type_id
              WHERE r.guest_id = g.id ORDER BY r.check_in DESC LIMIT 1) AS last_room,
            (SELECT COALESCE(SUM(total),0) FROM reservations r WHERE r.guest_id = g.id AND r.status IN ('confirmed','checked_in','checked_out')) AS lifetime_value
       FROM guests g WHERE ${clauses.join(' AND ')} ORDER BY g.created_at DESC LIMIT 200`,
    params,
  )
  return c.json({ guests: rows })
})

guestRoutes.get('/guests/:id', requireStaff(['guests']), async (c) => {
  const db = c.env.DB
  const id = c.req.param('id')
  const guest = await one<Record<string, unknown>>(db, 'SELECT * FROM guests WHERE id = ?', [id])
  if (!guest) return c.json({ error: 'Guest not found.' }, 404)
  const reservations = await all<Record<string, unknown>>(db, `SELECT res.*, rt.name AS room_type, rm.number AS room_number
       FROM reservations res
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE res.guest_id = ? ORDER BY res.check_in DESC`, [id])
  const requests = await all<Record<string, unknown>>(db, 'SELECT * FROM guest_requests WHERE guest_id = ? ORDER BY created_at DESC', [id])
  const payments = await all<Record<string, unknown>>(db, 'SELECT p.* FROM payments p JOIN reservations r ON r.id = p.reservation_id WHERE r.guest_id = ? ORDER BY p.created_at DESC', [id])
  const feedback = await all<Record<string, unknown>>(db, 'SELECT * FROM guest_feedback WHERE guest_id = ? ORDER BY created_at DESC', [id])
  return c.json({ guest, reservations, requests, payments, feedback })
})

guestRoutes.patch('/guests/:id', requireStaff(['guests']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.firstName === 'string') { sets.push('first_name = ?'); params.push(payload.firstName) }
  if (typeof payload.lastName === 'string') { sets.push('last_name = ?'); params.push(payload.lastName) }
  if (typeof payload.phone === 'string') { sets.push('phone = ?'); params.push(payload.phone) }
  if (typeof payload.country === 'string') { sets.push('country = ?'); params.push(payload.country) }
  if (typeof payload.loyaltyTier === 'string') { sets.push('loyalty_tier = ?'); params.push(payload.loyaltyTier) }
  if (typeof payload.dietary === 'string') { sets.push('dietary = ?'); params.push(payload.dietary) }
  if (typeof payload.preferences === 'object' && payload.preferences) { sets.push('preferences_json = ?'); params.push(JSON.stringify(payload.preferences)) }
  if (typeof payload.notes === 'string') { sets.push('notes = ?'); params.push(payload.notes) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE guests SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'guest.updated', 'guest', id, null)
  return c.json({ ok: true })
})
