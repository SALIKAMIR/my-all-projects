import { Hono } from 'hono'

import { addDays, todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, one, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const teamRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

/** Staff directory, headcount and the next two weeks of shifts. */
teamRoutes.get('/team', requireStaff(['team']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const staff = await all<Record<string, unknown>>(
    db,
    `SELECT s.id, s.name, s.email, s.role, s.department, s.active, s.last_login_at, s.created_at,
            (SELECT COUNT(*) FROM staff_shifts sh WHERE sh.staff_id = s.id) AS shift_count
       FROM staff s WHERE s.property_id = ? ORDER BY s.active DESC, s.name`,
    [property.id],
  )
  const from = todayISO()
  const to = addDays(from, 14)
  const shifts = await all<Record<string, unknown>>(
    db,
    `SELECT sh.id, sh.staff_id, sh.starts_at, sh.ends_at, sh.department, sh.notes, s.name AS staff_name, s.role
       FROM staff_shifts sh JOIN staff s ON s.id = sh.staff_id
      WHERE sh.property_id = ? AND sh.ends_at >= ? AND sh.starts_at <= ?
      ORDER BY sh.starts_at`,
    [property.id, `${from}T00:00`, `${to}T23:59`],
  )
  const todayStart = `${from}T00:00`
  const todayEnd = `${from}T23:59`
  const onShiftToday = shifts.filter((s) => String(s.starts_at) <= todayEnd && String(s.ends_at) >= todayStart).length
  const departments = await all<{ department: string; count: number }>(
    db,
    `SELECT COALESCE(department, 'Unassigned') AS department, COUNT(*) AS count
       FROM staff WHERE property_id = ? AND active = 1 GROUP BY department ORDER BY count DESC`,
    [property.id],
  )
  return c.json({ staff, shifts, from, to, onShiftToday, departments })
})

teamRoutes.post('/team/shifts', requireStaff(['team']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const member = await one<{ id: string; department: string | null }>(c.env.DB, 'SELECT id, department FROM staff WHERE id = ? AND property_id = ?', [
    String(payload.staffId ?? ''),
    property.id,
  ])
  if (!member) return c.json({ error: 'Choose a team member.' }, 422)
  const startsAt = String(payload.startsAt ?? '')
  const endsAt = String(payload.endsAt ?? '')
  if (!startsAt || !endsAt || endsAt <= startsAt) return c.json({ error: 'The shift must end after it starts.' }, 422)
  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    'INSERT INTO staff_shifts (id, property_id, staff_id, starts_at, ends_at, department, notes, created_at) VALUES (?,?,?,?,?,?,?,?)',
    [id, property.id, member.id, startsAt, endsAt, String(payload.department ?? member.department ?? 'Front of house'), typeof payload.notes === 'string' ? payload.notes : null, nowISO()],
  )
  await audit(c.env.DB, staff.propertyId, staff.name, 'shift.created', 'staff_shift', id, `${startsAt} → ${endsAt}`)
  return c.json({ ok: true, id }, 201)
})

teamRoutes.delete('/team/shifts/:id', requireStaff(['team']), async (c) => {
  const id = c.req.param('id')
  const staff = c.get('staff')
  await run(c.env.DB, 'DELETE FROM staff_shifts WHERE id = ?', [id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'shift.removed', 'staff_shift', id, null)
  return c.json({ ok: true })
})
