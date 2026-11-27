import { Hono } from 'hono'

import { addDays, todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, notify, nowISO, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const maintenanceRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

maintenanceRoutes.get('/maintenance', requireStaff(['maintenance']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT m.*, r.number AS room_number, rt.name AS room_type
       FROM maintenance_requests m LEFT JOIN rooms r ON r.id = m.room_id LEFT JOIN room_types rt ON rt.id = r.room_type_id
      WHERE m.property_id = ? ORDER BY m.priority DESC, m.created_at DESC`,
    [property.id],
  )
  return c.json({ requests: rows })
})

maintenanceRoutes.post('/maintenance', requireStaff(['maintenance']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const id = crypto.randomUUID()
  const roomId = typeof payload.roomId === 'string' ? payload.roomId : null
  await run(c.env.DB, `INSERT INTO maintenance_requests (id, property_id, room_id, title, description, priority, status, reported_by, assigned_to, cost, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [
    id, property.id, roomId, String(payload.title), String(payload.description ?? ''), String(payload.priority ?? 'normal'),
    'open', staff.name, typeof payload.assignedTo === 'string' ? payload.assignedTo : null,
    Number(payload.cost ?? 0), nowISO(),
  ])
  if (roomId && payload.blockRoom) {
    await run(c.env.DB, "UPDATE rooms SET status='out_of_order', updated_at=? WHERE id=? AND property_id=?", [nowISO(), roomId, property.id])
    await run(c.env.DB, `INSERT INTO room_blocks (id, property_id, room_id, from_date, to_date, kind, reason, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, [
      crypto.randomUUID(), property.id, roomId, todayISO(), addDays(todayISO(), 365), 'out_of_order', String(payload.title), 'active', staff.name, nowISO(),
    ])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'maintenance.created', 'maintenance_request', id, String(payload.title))
  await notify(c.env.DB, { propertyId: property.id, kind: 'maintenance_request', title: `Maintenance · ${String(payload.title)}`, body: roomId ? `Room ${roomId}` : 'General', entityType: 'maintenance_request', entityId: id, roleScope: 'maintenance,housekeeping_manager,manager,owner' })
  return c.json({ ok: true, id }, 201)
})

maintenanceRoutes.patch('/maintenance/:id', requireStaff(['maintenance']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const reqRow = await one<{ status: string; room_id: string | null }>(c.env.DB, 'SELECT status, room_id FROM maintenance_requests WHERE id = ?', [id])
  if (!reqRow) return c.json({ error: 'Request not found.' }, 404)
  const next = String(payload.status ?? reqRow.status)
  const now = nowISO()
  await run(c.env.DB, 'UPDATE maintenance_requests SET status=?, assigned_to=COALESCE(?,assigned_to), resolved_at=?, resolution_note=COALESCE(?,resolution_note), cost=COALESCE(?,cost) WHERE id=?', [
    next, typeof payload.assignedTo === 'string' ? payload.assignedTo : null,
    next === 'resolved' ? now : null, typeof payload.resolutionNote === 'string' ? payload.resolutionNote : null,
    typeof payload.cost === 'number' ? payload.cost : null, id,
  ])
  if (next === 'resolved' && reqRow.room_id) {
    await run(c.env.DB, "UPDATE room_blocks SET status='released' WHERE room_id=? AND kind='out_of_order' AND status='active'", [reqRow.room_id])
    await run(c.env.DB, "UPDATE rooms SET status='vacant', housekeeping='dirty', updated_at=? WHERE id=?", [now, reqRow.room_id])
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'maintenance.updated', 'maintenance_request', id, `${reqRow.status} -> ${next}`)
  return c.json({ ok: true, status: next })
})
