import { Hono } from 'hono'

import { hashPassword, requireStaff, type Role } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, run, type Env } from '../../db'
import { badJson, body, errors } from '../../http'

export const settingsRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

settingsRoutes.get('/settings', requireStaff(['*']), async (c) => {
  const property = await getProperty(c.env.DB)
  const ratePlans = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM rate_plans WHERE property_id = ? ORDER BY code', [property.id])
  const offers = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM offer_codes WHERE property_id = ? ORDER BY code', [property.id])
  const calendar = await all<Record<string, unknown>>(c.env.DB, 'SELECT * FROM rate_calendar WHERE property_id = ? ORDER BY date', [property.id])
  const staff = await all<Record<string, unknown>>(c.env.DB, 'SELECT id, name, email, role, department, active, last_login_at FROM staff WHERE property_id = ? ORDER BY name', [property.id])
  return c.json({ property, ratePlans, offers, calendar, staff })
})

settingsRoutes.patch('/settings/property', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.name === 'string') { sets.push('name = ?'); params.push(payload.name) }
  if (typeof payload.taxRate === 'number') { sets.push('tax_rate = ?'); params.push(payload.taxRate) }
  if (typeof payload.cityTax === 'number') { sets.push('city_tax_per_adult_night = ?'); params.push(payload.cityTax) }
  if (typeof payload.checkInTime === 'string') { sets.push('check_in_time = ?'); params.push(payload.checkInTime) }
  if (typeof payload.checkOutTime === 'string') { sets.push('check_out_time = ?'); params.push(payload.checkOutTime) }
  if (typeof payload.settings === 'object' && payload.settings) { sets.push('settings_json = ?'); params.push(JSON.stringify(payload.settings)) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(property.id)
  await run(c.env.DB, `UPDATE properties SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'settings.property_updated', 'property', property.id, null)
  return c.json({ ok: true })
})

settingsRoutes.post('/settings/rate-plans', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const id = crypto.randomUUID()
  await run(c.env.DB, `INSERT INTO rate_plans (id, property_id, code, name, description, modifier, min_nights, cancellation_days, refundable, includes_breakfast, active) VALUES (?,?,?,?,?,?,?,?,?,?,1)`, [
    id, property.id, String(payload.code), String(payload.name), String(payload.description ?? ''), Number(payload.modifier ?? 1), Number(payload.minNights ?? 1), Number(payload.cancellationDays ?? 7), payload.refundable ? 1 : 0, payload.includesBreakfast ? 1 : 0,
  ])
  await audit(c.env.DB, staff.propertyId, staff.name, 'rate_plan.created', 'rate_plan', id, null)
  return c.json({ ok: true, id }, 201)
})

settingsRoutes.patch('/settings/rate-plans/:code', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const code = c.req.param('code')
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.name === 'string') { sets.push('name = ?'); params.push(payload.name) }
  if (typeof payload.modifier === 'number') { sets.push('modifier = ?'); params.push(payload.modifier) }
  if (typeof payload.minNights === 'number') { sets.push('min_nights = ?'); params.push(payload.minNights) }
  if (typeof payload.cancellationDays === 'number') { sets.push('cancellation_days = ?'); params.push(payload.cancellationDays) }
  if (typeof payload.refundable === 'boolean') { sets.push('refundable = ?'); params.push(payload.refundable ? 1 : 0) }
  if (typeof payload.includesBreakfast === 'boolean') { sets.push('includes_breakfast = ?'); params.push(payload.includesBreakfast ? 1 : 0) }
  if (typeof payload.active === 'boolean') { sets.push('active = ?'); params.push(payload.active ? 1 : 0) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(code, property.id)
  await run(c.env.DB, `UPDATE rate_plans SET ${sets.join(', ')} WHERE code = ? AND property_id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'rate_plan.updated', 'rate_plan', code, null)
  return c.json({ ok: true })
})

settingsRoutes.post('/settings/calendar', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const id = crypto.randomUUID()
  await run(c.env.DB, `INSERT OR REPLACE INTO rate_calendar (id, property_id, room_type_id, date, adjustment, min_nights, closed) VALUES (?,?,?,?,?,?,?)`, [
    id, property.id, typeof payload.roomTypeId === 'string' ? payload.roomTypeId : null, String(payload.date), Number(payload.adjustment ?? 0), Number(payload.minNights ?? 0), payload.closed ? 1 : 0,
  ])
  await audit(c.env.DB, staff.propertyId, staff.name, 'calendar.updated', 'rate_calendar', id, null)
  return c.json({ ok: true, id })
})

settingsRoutes.delete('/settings/calendar/:id', requireStaff(['*']), async (c) => {
  const id = c.req.param('id')
  const staff = c.get('staff')
  await run(c.env.DB, 'DELETE FROM rate_calendar WHERE id = ?', [id])
  await audit(c.env.DB, staff.propertyId, staff.name, 'calendar.removed', 'rate_calendar', id, null)
  return c.json({ ok: true })
})

settingsRoutes.post('/team', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const property = await getProperty(c.env.DB)
  const fieldErrors: Record<string, string> = {}
  const name = String(payload.name ?? '').trim()
  const email = String(payload.email ?? '').trim().toLowerCase()
  const password = String(payload.password ?? '')
  const role = String(payload.role ?? 'front_desk') as Role
  if (name.length < 2) fieldErrors.name = 'Enter a name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fieldErrors.email = 'Add a valid email.'
  if (password.length < 10) fieldErrors.password = 'Use at least 10 characters.'
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)
  const id = crypto.randomUUID()
  await run(c.env.DB, `INSERT INTO staff (id, property_id, name, email, role, department, password_hash, active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, [
    id, property.id, name, email, role, typeof payload.department === 'string' ? payload.department : null, await hashPassword(password), 1, nowISO(),
  ])
  await audit(c.env.DB, staff.propertyId, staff.name, 'staff.created', 'staff', id, role)
  return c.json({ ok: true, id }, 201)
})

settingsRoutes.patch('/team/:id', requireStaff(['*']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.role === 'string') { sets.push('role = ?'); params.push(payload.role) }
  if (typeof payload.department === 'string') { sets.push('department = ?'); params.push(payload.department) }
  if (typeof payload.active === 'boolean') { sets.push('active = ?'); params.push(payload.active ? 1 : 0) }
  if (typeof payload.password === 'string' && payload.password.length >= 10) { sets.push('password_hash = ?'); params.push(await hashPassword(payload.password)) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE staff SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'staff.updated', 'staff', id, null)
  return c.json({ ok: true })
})
