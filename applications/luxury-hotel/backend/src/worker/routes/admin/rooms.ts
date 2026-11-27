import { Hono } from 'hono'

import { addDays, todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const roomRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

roomRoutes.get('/rack', requireStaff(['rack']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const from = c.req.query('from') ?? todayISO()
  const to = c.req.query('to') ?? addDays(from, 6)
  const rooms = await all<Record<string, unknown>>(
    db,
    `SELECT r.id, r.number, r.floor, r.status, r.housekeeping, rt.name AS room_type, rt.slug AS room_type_slug
       FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id
      WHERE r.property_id = ? ORDER BY r.number`,
    [property.id],
  )
  const nights = await all<Record<string, unknown>>(
    db,
    `SELECT n.night, n.room_id, res.id AS reservation_id, res.reference, res.status, res.check_in, res.check_out,
            g.first_name || ' ' || g.last_name AS guest
       FROM reservation_nights n
       JOIN reservations res ON res.id = n.reservation_id
       JOIN guests g ON g.id = res.guest_id
      WHERE res.property_id = ? AND n.night >= ? AND n.night <= ?`,
    [property.id, from, to],
  )
  const blocks = await all<Record<string, unknown>>(
    db,
    `SELECT room_id, from_date, to_date, kind, reason, status FROM room_blocks WHERE property_id = ? AND status='active' AND from_date <= ? AND to_date >= ?`,
    [property.id, to, from],
  )
  return c.json({ from, to, rooms, nights, blocks })
})

roomRoutes.get('/rooms', requireStaff(['rack']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT r.*, rt.name AS room_type, rt.slug AS room_type_slug, rt.base_rate
       FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id
      WHERE r.property_id = ? ORDER BY r.number`,
    [property.id],
  )
  const types = await all<Record<string, unknown>>(db, 'SELECT * FROM room_types WHERE property_id = ? ORDER BY sort_order', [property.id])
  return c.json({ rooms: rows, roomTypes: types })
})

roomRoutes.patch('/room-types/:slug', requireStaff(['rack']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const slug = c.req.param('slug')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.baseRate === 'number' && payload.baseRate > 0) { sets.push('base_rate = ?'); params.push(Math.round(payload.baseRate * 100) / 100) }
  if (typeof payload.maxAdults === 'number' && payload.maxAdults > 0) { sets.push('max_adults = ?'); params.push(Math.floor(payload.maxAdults)) }
  if (typeof payload.maxChildren === 'number' && payload.maxChildren >= 0) { sets.push('max_children = ?'); params.push(Math.floor(payload.maxChildren)) }
  if (typeof payload.active === 'boolean') { sets.push('active = ?'); params.push(payload.active ? 1 : 0) }
  if (typeof payload.name === 'string' && payload.name.trim().length > 1) { sets.push('name = ?'); params.push(payload.name.trim()) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(slug, property.id)
  await run(c.env.DB, `UPDATE room_types SET ${sets.join(', ')} WHERE slug = ? AND property_id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'room_type.updated', 'room_type', slug, JSON.stringify(payload))
  return c.json({ ok: true })
})

roomRoutes.patch('/rooms/:id', requireStaff(['rack']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.status === 'string') { sets.push('status = ?'); params.push(payload.status) }
  if (typeof payload.housekeeping === 'string') { sets.push('housekeeping = ?'); params.push(payload.housekeeping) }
  if (typeof payload.notes === 'string') { sets.push('notes = ?'); params.push(payload.notes) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  sets.push('updated_at = ?')
  params.push(nowISO(), id, property.id)
  await run(c.env.DB, `UPDATE rooms SET ${sets.join(', ')} WHERE id = ? AND property_id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'room.updated', 'room', id, JSON.stringify(payload))
  return c.json({ ok: true })
})

roomRoutes.post('/rooms/:id/block', requireStaff(['rack']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const from = String(payload.from ?? payload.fromDate ?? todayISO())
  const to = String(payload.to ?? payload.toDate ?? addDays(todayISO(), 1))
  const kind = String(payload.kind ?? 'out_of_order')
  const reason = String(payload.reason ?? '')
  const blockId = crypto.randomUUID()
  await run(c.env.DB, `INSERT INTO room_blocks (id, property_id, room_id, from_date, to_date, kind, reason, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, [blockId, property.id, id, from, to, kind, reason, 'active', staff.name, nowISO()])
  if (kind === 'out_of_order') await run(c.env.DB, "UPDATE rooms SET status='out_of_order', updated_at=? WHERE id=? AND property_id=?", [nowISO(), id, property.id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'room.blocked', 'room', id, `${from} -> ${to} ${kind}`)
  return c.json({ ok: true, id: blockId })
})

roomRoutes.post('/blocks/:id/release', requireStaff(['rack']), async (c) => {
  const id = c.req.param('id')
  const staff = c.get('staff')
  const block = await one<{ room_id: string; kind: string }>(c.env.DB, 'SELECT room_id, kind FROM room_blocks WHERE id = ?', [id])
  if (!block) return c.json({ error: 'Block not found.' }, 404)
  await run(c.env.DB, "UPDATE room_blocks SET status='released' WHERE id = ?", [id])
  if (block.kind === 'out_of_order') {
    await run(c.env.DB, "UPDATE rooms SET status='vacant', updated_at=? WHERE id=?", [nowISO(), block.room_id])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'room.block_released', 'room_block', id, null)
  return c.json({ ok: true })
})
