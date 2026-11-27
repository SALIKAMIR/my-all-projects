import { Hono } from 'hono'
import { getCookie } from 'hono/cookie'

import {
  clearStaffCookie,
  createStaffSession,
  hashPassword,
  requireStaff,
  ROLE_LABELS,
  sameOrigin,
  setStaffCookie,
  STAFF_COOKIE,
  verifyPassword,
} from '../../auth'
import type { Vars } from '../../auth'
import { audit, getProperty, nowISO, one, run, type Env } from '../../db'
import { badJson, body, errors } from '../../http'

export const authRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

authRoutes.get('/setup-status', async (c) => {
  const row = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM staff')
  return c.json({ needsSetup: Number(row?.count ?? 0) === 0 })
})

authRoutes.post('/setup', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const existing = await one<{ count: number }>(c.env.DB, 'SELECT COUNT(*) AS count FROM staff')
  if (Number(existing?.count ?? 0) > 0) return c.json({ error: 'Setup already completed.' }, 409)
  const name = String(payload.name ?? '').trim()
  const email = String(payload.email ?? '').trim().toLowerCase()
  const password = String(payload.password ?? '')
  const property = await getProperty(c.env.DB)
  const fieldErrors: Record<string, string> = {}
  if (name.length < 2) fieldErrors.name = 'Enter your name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fieldErrors.email = 'Add a valid email.'
  if (password.length < 10) fieldErrors.password = 'Use at least 10 characters.'
  if (Object.keys(fieldErrors).length) return errors(fieldErrors)

  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    `INSERT INTO staff (id, property_id, name, email, role, department, password_hash, active, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [id, property.id, name, email, 'owner', 'Management', await hashPassword(password), 1, nowISO()],
  )
  const session = await createStaffSession(c.env.DB, id)
  setStaffCookie(c, session)
  await audit(c.env.DB, property.id, 'system', 'staff.setup', 'staff', id, 'Owner account created during first-run setup.')
  return c.json({ ok: true, role: 'owner', name, email })
})

authRoutes.post('/login', async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const email = String(payload.email ?? '').trim().toLowerCase()
  const password = String(payload.password ?? '')
  const row = await one<{ id: string; password_hash: string; name: string; role: string; property_id: string; active: number }>(
    c.env.DB,
    'SELECT id, password_hash, name, role, property_id, active FROM staff WHERE email = ?',
    [email],
  )
  if (!row || !row.active) return c.json({ error: 'Those credentials do not match any active staff account.' }, 401)
  if (!(await verifyPassword(password, row.password_hash))) {
    return c.json({ error: 'Those credentials do not match any active staff account.' }, 401)
  }
  const session = await createStaffSession(c.env.DB, row.id)
  setStaffCookie(c, session)
  await run(c.env.DB, 'UPDATE staff SET last_login_at = ? WHERE id = ?', [nowISO(), row.id])
  return c.json({ ok: true, staff: { id: row.id, name: row.name, email, role: row.role } })
})

authRoutes.post('/logout', (c) => {
  const value = getCookie(c, STAFF_COOKIE)
  if (value) run(c.env.DB, 'DELETE FROM staff_sessions WHERE token = ?', [value]).catch(() => {})
  clearStaffCookie(c)
  return c.json({ ok: true })
})

authRoutes.get('/me', requireStaff(), async (c) => {
  const staff = c.get('staff')
  return c.json({ staff: { ...staff, label: ROLE_LABELS[staff.role] } })
})

// CSRF-ish same origin for mutations
authRoutes.use('*', async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return next()
  return sameOrigin(c, next)
})
