import { Hono } from 'hono'

import { todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const spaRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

spaRoutes.get('/spa', requireStaff(['spa']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const date = c.req.query('date') ?? todayISO()
  const appointments = await all<Record<string, unknown>>(
    db,
    `SELECT a.*, t.name AS therapist_name FROM spa_appointments a LEFT JOIN therapists t ON t.id = a.therapist_id
      WHERE a.property_id = ? AND a.date = ? ORDER BY a.time`,
    [property.id, date],
  )
  const therapists = await all<Record<string, unknown>>(db, 'SELECT * FROM therapists WHERE property_id = ? ORDER BY name', [property.id])
  const treatments = await all<Record<string, unknown>>(db, 'SELECT * FROM spa_treatments WHERE property_id = ? ORDER BY name', [property.id])
  return c.json({ appointments, therapists, treatments, date })
})

spaRoutes.patch('/spa/:id', requireStaff(['spa']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.status === 'string') { sets.push('status = ?'); params.push(payload.status) }
  if (typeof payload.therapistId === 'string') { sets.push('therapist_id = ?'); params.push(payload.therapistId) }
  if (typeof payload.notes === 'string') { sets.push('notes = ?'); params.push(payload.notes) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE spa_appointments SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'spa.updated', 'spa_appointment', id, null)
  return c.json({ ok: true })
})
