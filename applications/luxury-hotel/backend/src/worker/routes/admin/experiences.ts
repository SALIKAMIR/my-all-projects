import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const experienceRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

experienceRoutes.get('/experiences', requireStaff(['spa']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const bookings = await all<Record<string, unknown>>(db, 'SELECT * FROM experience_bookings WHERE property_id = ? ORDER BY date DESC LIMIT 200', [property.id])
  const catalog = await all<Record<string, unknown>>(db, 'SELECT * FROM experiences WHERE property_id = ? ORDER BY name', [property.id])
  return c.json({ bookings, catalog })
})

experienceRoutes.patch('/experiences/:id', requireStaff(['spa']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.status === 'string') { sets.push('status = ?'); params.push(payload.status) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE experience_bookings SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'experience.updated', 'experience_booking', id, null)
  return c.json({ ok: true })
})
