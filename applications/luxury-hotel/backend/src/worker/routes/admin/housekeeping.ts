import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, notify, nowISO, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const housekeepingRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

housekeepingRoutes.get('/housekeeping', requireStaff(['housekeeping']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const status = c.req.query('status') ?? 'all'
  const clauses = ['hk.property_id = ?']
  const params: (string | number)[] = [property.id]
  if (status !== 'all') { clauses.push('hk.status = ?'); params.push(status) }
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT hk.*, r.number AS room_number, rt.name AS room_type
       FROM housekeeping_tasks hk JOIN rooms r ON r.id = hk.room_id JOIN room_types rt ON rt.id = r.room_type_id
      WHERE ${clauses.join(' AND ')} ORDER BY hk.priority DESC, hk.created_at`,
    params,
  )
  const rooms = await all<Record<string, unknown>>(
    db,
    `SELECT r.id, r.number, r.status, r.housekeeping, rt.name AS room_type
       FROM rooms r JOIN room_types rt ON rt.id = r.room_type_id WHERE r.property_id = ? ORDER BY r.number`,
    [property.id],
  )
  return c.json({ tasks: rows, rooms })
})

housekeepingRoutes.post('/housekeeping', requireStaff(['housekeeping']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const id = crypto.randomUUID()
  await run(c.env.DB, `INSERT INTO housekeeping_tasks (id, property_id, room_id, kind, priority, status, assigned_to, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, [
    id, property.id, String(payload.roomId), String(payload.kind ?? 'routine'), String(payload.priority ?? 'normal'), 'pending',
    typeof payload.assignedTo === 'string' ? payload.assignedTo : null, typeof payload.notes === 'string' ? payload.notes : null, nowISO(),
  ])
  await audit(c.env.DB, staff.propertyId, staff.name, 'housekeeping.created', 'housekeeping_task', id, null)
  return c.json({ ok: true, id }, 201)
})

housekeepingRoutes.patch('/housekeeping/:id', requireStaff(['housekeeping']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const task = await one<{ room_id: string; status: string }>(c.env.DB, 'SELECT room_id, status FROM housekeeping_tasks WHERE id = ?', [id])
  if (!task) return c.json({ error: 'Task not found.' }, 404)
  const next = String(payload.status ?? task.status)
  const now = nowISO()
  await run(c.env.DB, 'UPDATE housekeeping_tasks SET status=?, assigned_to=COALESCE(?,assigned_to), notes=COALESCE(?,notes), started_at=COALESCE(started_at,?), completed_at=?, inspected_at=?, inspected_by=? WHERE id=?', [
    next,
    typeof payload.assignedTo === 'string' ? payload.assignedTo : null,
    typeof payload.notes === 'string' ? payload.notes : null,
    next === 'in_progress' ? now : null,
    next === 'done' || next === 'inspected' ? now : null,
    next === 'inspected' ? now : null,
    next === 'inspected' ? staff.name : null,
    id,
  ])
  if (next === 'in_progress') await run(c.env.DB, "UPDATE rooms SET housekeeping='in_progress', updated_at=? WHERE id=?", [now, task.room_id])
  if (next === 'done') await run(c.env.DB, "UPDATE rooms SET housekeeping='clean', updated_at=? WHERE id=?", [now, task.room_id])
  if (next === 'inspected') {
    await run(c.env.DB, "UPDATE rooms SET housekeeping='inspected', status='vacant', updated_at=? WHERE id=?", [now, task.room_id])
    const property = await getProperty(c.env.DB)
    await notify(c.env.DB, { propertyId: property.id, kind: 'room_inspected', title: 'Room inspected and released', body: `Task ${id} completed.`, entityType: 'housekeeping_task', entityId: id, roleScope: 'front_desk,housekeeping,manager,owner' })
  }
  await audit(c.env.DB, staff.propertyId, staff.name, 'housekeeping.updated', 'housekeeping_task', id, `${task.status} -> ${next}`)
  return c.json({ ok: true, status: next })
})
