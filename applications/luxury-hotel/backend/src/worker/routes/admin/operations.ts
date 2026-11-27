import { Hono } from 'hono'

import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const operationsRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

operationsRoutes.get('/notifications', requireStaff(['dashboard']), async (c) => {
  const property = await getProperty(c.env.DB)
  const rows = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM notifications WHERE property_id = ? ORDER BY created_at DESC LIMIT 100', [property.id])
  return c.json({ notifications: rows })
})

operationsRoutes.post('/notifications/:id/read', requireStaff(['dashboard']), async (c) => {
  await run(c.env.DB, 'UPDATE notifications SET read_at = ? WHERE id = ?', [nowISO(), c.req.param('id')])
  return c.json({ ok: true })
})

operationsRoutes.get('/requests', requireStaff(['reservations']), async (c) => {
  const property = await getProperty(c.env.DB)
  const rows = await all<Record<string, unknown>>(c.env.DB, "SELECT gr.*, g.first_name || ' ' || g.last_name AS guest FROM guest_requests gr LEFT JOIN guests g ON g.id = gr.guest_id WHERE gr.property_id = ? ORDER BY gr.created_at DESC LIMIT 200", [property.id])
  return c.json({ requests: rows })
})

operationsRoutes.patch('/requests/:id', requireStaff(['reservations']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const id = c.req.param('id')
  await run(c.env.DB, 'UPDATE guest_requests SET status = ?, resolved_at = ?, resolved_by = ? WHERE id = ?', [String(payload.status ?? 'resolved'), nowISO(), staff.name, id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'guest_request.updated', 'guest_request', id, null)
  return c.json({ ok: true })
})

operationsRoutes.get('/audit', requireStaff(['*']), async (c) => {
  const property = await getProperty(c.env.DB)
  const rows = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM audit_logs WHERE property_id = ? ORDER BY created_at DESC LIMIT 200', [property.id])
  return c.json({ entries: rows })
})
