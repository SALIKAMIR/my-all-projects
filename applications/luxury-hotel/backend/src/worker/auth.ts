import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

import { nowISO, one, run, token, type Env } from './db'

export type Role =
  | 'owner'
  | 'manager'
  | 'front_desk'
  | 'reservation_manager'
  | 'housekeeping_manager'
  | 'housekeeping'
  | 'maintenance'
  | 'finance'
  | 'restaurant'
  | 'spa_manager'

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  manager: 'General Manager',
  front_desk: 'Front Desk',
  reservation_manager: 'Reservation Manager',
  housekeeping_manager: 'Housekeeping Manager',
  housekeeping: 'Housekeeping',
  maintenance: 'Maintenance',
  finance: 'Finance Manager',
  restaurant: 'Restaurant Staff',
  spa_manager: 'Spa Manager',
}

/** Scopes are enforced by the API, not only by hiding navigation. */
const PERMISSIONS: Record<Role, string[]> = {
  owner: ['*'],
  manager: ['*'],
  front_desk: ['dashboard', 'reservations', 'rack', 'housekeeping', 'guests', 'dining', 'spa', 'finance'],
  reservation_manager: ['dashboard', 'reservations', 'rack', 'guests', 'dining', 'spa', 'reports'],
  housekeeping_manager: ['dashboard', 'rack', 'housekeeping', 'maintenance', 'team'],
  housekeeping: ['rack', 'housekeeping'],
  maintenance: ['rack', 'maintenance'],
  finance: ['dashboard', 'finance', 'reports', 'reservations'],
  restaurant: ['dashboard', 'dining', 'guests'],
  spa_manager: ['dashboard', 'spa', 'guests', 'reservations'],
}

export function can(role: Role, scope: string) {
  const list = PERMISSIONS[role] ?? []
  return list.includes('*') || list.includes(scope)
}

export type Staff = {
  id: string
  name: string
  email: string
  role: Role
  department: string | null
  propertyId: string
}

export type Vars = { staff: Staff; guestId?: string }

export const STAFF_COOKIE = 'ah_staff'
export const GUEST_COOKIE = 'ah_guest'
const SESSION_HOURS = 12
const ITERATIONS = 100_000

const enc = new TextEncoder()
const toHex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' }, key, 256)
  return toHex(bits)
}

/** PBKDF2-SHA256, 100k iterations, per-user salt. Format: salt:hash. */
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `${toHex(salt)}:${await derive(password, salt, ITERATIONS)}`
}

function equal(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verifyPassword(password: string, stored: string) {
  const [saltHex, hash] = stored.split(':')
  if (!saltHex || !hash) return false
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)))
  const candidate = await derive(password, salt, ITERATIONS)
  return equal(candidate, hash)
}

export async function createStaffSession(db: D1Database, staffId: string) {
  const value = token(32)
  const expires = new Date(Date.now() + SESSION_HOURS * 3_600_000).toISOString()
  await run(db, 'INSERT INTO staff_sessions (token, staff_id, expires_at, created_at) VALUES (?,?,?,?)', [value, staffId, expires, nowISO()])
  return value
}

export async function readStaffSession(db: D1Database, value: string): Promise<Staff | null> {
  const row = await one<Record<string, unknown>>(
    db,
    `SELECT s.id, s.name, s.email, s.role, s.department, s.property_id
       FROM staff_sessions ss JOIN staff s ON s.id = ss.staff_id
      WHERE ss.token = ? AND ss.expires_at > ? AND s.active = 1`,
    [value, nowISO()],
  )
  if (!row) return null
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: String(row.role) as Role,
    department: (row.department as string | null) ?? null,
    propertyId: String(row.property_id),
  }
}

export function setStaffCookie(c: Context, value: string) {
  setCookie(c, STAFF_COOKIE, value, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: new URL(c.req.url).protocol === 'https:',
    maxAge: SESSION_HOURS * 3600,
  })
}

export function clearStaffCookie(c: Context) {
  deleteCookie(c, STAFF_COOKIE, { path: '/' })
}

export function setGuestCookie(c: Context, value: string) {
  setCookie(c, GUEST_COOKIE, value, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    secure: new URL(c.req.url).protocol === 'https:',
    maxAge: 30 * 24 * 3600,
  })
}

export function clearGuestCookie(c: Context) {
  deleteCookie(c, GUEST_COOKIE, { path: '/' })
}

export function requireStaff(scopes: string[] = []): MiddlewareHandler<{ Bindings: Env; Variables: Vars }> {
  return async (c, next) => {
    const value = getCookie(c, STAFF_COOKIE)
    if (!value) return c.json({ error: 'Sign in to continue.' }, 401)
    const staff = await readStaffSession(c.env.DB, value)
    if (!staff) return c.json({ error: 'Your session has expired. Sign in again.' }, 401)
    const missing = scopes.find((scope) => !can(staff.role, scope))
    if (missing) return c.json({ error: `Your role (${ROLE_LABELS[staff.role]}) does not allow this action.` }, 403)
    c.set('staff', staff)
    await next()
  }
}

/** Cookie sessions use SameSite=Lax; mutations additionally require JSON and a same-origin header. */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  const origin = c.req.header('origin')
  if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: 'Cross-origin request refused.' }, 403)
  const json = (c.req.header('content-type') ?? '').includes('application/json')
  // A bodyless DELETE still has an Origin header, which is enough proof for SameSite=Lax cookies.
  if (!json && !(c.req.method === 'DELETE' && origin)) return c.json({ error: 'Send a JSON body.' }, 415)
  await next()
}
