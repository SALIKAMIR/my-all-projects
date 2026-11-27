import { Hono } from 'hono'

import { todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, audit, getProperty, nowISO, parseJson, reference as newReference, run, type Env } from '../../db'
import { badJson, body } from '../../http'

export const diningRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

diningRoutes.get('/dining', requireStaff(['dining']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const date = c.req.query('date') ?? todayISO()
  const rows = await all<Record<string, unknown>>(
    db,
    `SELECT d.*, t.number AS table_number, t.seats FROM dining_reservations d LEFT JOIN dining_tables t ON t.id = d.table_id
      WHERE d.property_id = ? AND d.date = ? ORDER BY d.time`,
    [property.id, date],
  )
  const tables = await all<Record<string, unknown>>(db, 'SELECT * FROM dining_tables WHERE property_id = ? ORDER BY venue_id, number', [property.id])
  return c.json({ reservations: rows, tables, date })
})

diningRoutes.patch('/dining/:id', requireStaff(['dining']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const id = c.req.param('id')
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.status === 'string') { sets.push('status = ?'); params.push(payload.status) }
  if (typeof payload.tableId === 'string') { sets.push('table_id = ?'); params.push(payload.tableId) }
  if (typeof payload.notes === 'string') { sets.push('notes = ?'); params.push(payload.notes) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(id)
  await run(c.env.DB, `UPDATE dining_reservations SET ${sets.join(', ')} WHERE id = ?`, params)
  await audit(c.env.DB, staff.propertyId, staff.name, 'dining.updated', 'dining_reservation', id, null)
  return c.json({ ok: true })
})

/* ------------------------------- service -------------------------------- */

const VENUES = ['lumiere', 'terrace', 'cafe']

/** The floor: tables with a live state derived from today's covers and open tabs. */
diningRoutes.get('/restaurant', requireStaff(['dining']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const date = c.req.query('date') ?? todayISO()
  const [tables, reservations, menu, orders] = await Promise.all([
    all<Record<string, any>>(db, 'SELECT * FROM dining_tables WHERE property_id = ? ORDER BY venue_id, label', [property.id]),
    all<Record<string, any>>(
      db,
      `SELECT d.*, t.label AS table_label, t.seats AS table_seats
         FROM dining_reservations d LEFT JOIN dining_tables t ON t.id = d.table_id
        WHERE d.property_id = ? AND d.date = ? ORDER BY d.time`,
      [property.id, date],
    ),
    all<Record<string, any>>(db, 'SELECT * FROM dining_menu_items WHERE property_id = ? ORDER BY venue_id, sort_order, name', [property.id]),
    all<Record<string, any>>(
      db,
      `SELECT o.*, t.label AS table_label
         FROM venue_orders o LEFT JOIN dining_tables t ON t.id = o.table_id
        WHERE o.property_id = ? AND (o.status IN ('open', 'served') OR date(o.created_at) = date('now'))
        ORDER BY o.created_at DESC`,
      [property.id],
    ),
  ])

  const today = new Date().toISOString().slice(0, 10)
  const withItems: Record<string, any>[] = orders.map((o) => ({ ...o, items: parseJson<any[]>(o.items_json, []) }))
  const enriched: Record<string, any>[] = tables.map((t) => {
    const seated = reservations.find((r) => r.table_id === t.id && r.status === 'seated')
    const reserved = reservations.find((r) => r.table_id === t.id && (r.status === 'confirmed' || r.status === 'pending'))
    const tab = withItems.find((o) => o.table_id === t.id && (o.status === 'open' || o.status === 'served'))
    const booking = seated ?? reserved ?? null
    return {
      ...t,
      state: seated || tab ? 'seated' : reserved ? 'reserved' : 'free',
      guest_name: booking?.guest_name ?? tab?.guest_name ?? null,
      booking_time: booking?.time ?? null,
      reference: booking?.reference ?? tab?.reference ?? null,
      open_tab: tab?.reference ?? null,
    }
  })

  const live = enriched.filter((t) => VENUES.includes(String(t.venue_id)))
  const summary = {
    tables: live.length,
    free: live.filter((t) => t.state === 'free').length,
    reserved: live.filter((t) => t.state === 'reserved').length,
    seated: live.filter((t) => t.state === 'seated').length,
    covers: reservations.filter((r) => r.status !== 'cancelled' && r.status !== 'no_show').reduce((s, r) => s + Number(r.party ?? 0), 0),
    openTabs: withItems.filter((o) => o.status === 'open' || o.status === 'served').length,
    takingsToday: withItems.filter((o) => o.status === 'paid' && String(o.created_at ?? '').slice(0, 10) === today).reduce((s, o) => s + Number(o.total ?? 0), 0),
  }

  return c.json({ date, tables: enriched, reservations, menu, orders: withItems, summary })
})

diningRoutes.post('/restaurant/menu', requireStaff(['dining']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const venueId = String(payload.venueId ?? '')
  const name = String(payload.name ?? '').trim()
  const category = String(payload.category ?? '').trim() || 'Mains'
  const price = Number(payload.price)
  if (!VENUES.includes(venueId) || !name || !Number.isFinite(price) || price < 0) {
    return c.json({ error: 'Choose a venue, name the dish and enter a valid price.' }, 422)
  }
  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    'INSERT INTO dining_menu_items (id, property_id, venue_id, name, description, category, price, available, sort_order) VALUES (?,?,?,?,?,?,?,1,?)',
    [id, staff.propertyId, venueId, name, String(payload.description ?? '') || null, category, Math.round(price * 100) / 100, 99],
  )
  await audit(c.env.DB, staff.propertyId, staff.name, 'menu.created', 'menu_item', id, `${name} · ${price}`)
  return c.json({ ok: true, id })
})

diningRoutes.patch('/restaurant/menu/:id', requireStaff(['dining']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const sets: string[] = []
  const params: (string | number | null)[] = []
  if (typeof payload.price === 'number' && Number.isFinite(payload.price) && payload.price >= 0) {
    sets.push('price = ?')
    params.push(Math.round(payload.price * 100) / 100)
  }
  if (typeof payload.available === 'boolean') { sets.push('available = ?'); params.push(payload.available ? 1 : 0) }
  if (typeof payload.name === 'string' && payload.name.trim()) { sets.push('name = ?'); params.push(payload.name.trim()) }
  if (typeof payload.description === 'string') { sets.push('description = ?'); params.push(payload.description) }
  if (!sets.length) return c.json({ error: 'Nothing to update.' }, 422)
  params.push(c.req.param('id'))
  await run(c.env.DB, `UPDATE dining_menu_items SET ${sets.join(', ')} WHERE id = ? AND property_id = ?`, [...params, staff.propertyId])
  await audit(c.env.DB, staff.propertyId, staff.name, 'menu.updated', 'menu_item', c.req.param('id'), null)
  return c.json({ ok: true })
})

diningRoutes.post('/restaurant/orders', requireStaff(['dining']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const staff = c.get('staff')
  const venueId = String(payload.venueId ?? '')
  const tableId = String(payload.tableId ?? '')
  if (!VENUES.includes(venueId) || !tableId) return c.json({ error: 'Choose a table to open a tab.' }, 422)
  const items = Array.isArray(payload.items) ? payload.items : []
  const clean = items
    .map((item: any) => ({
      name: String(item?.name ?? '').slice(0, 80),
      price: Math.max(0, Number(item?.price ?? 0)),
      qty: Math.max(1, Math.min(20, Math.round(Number(item?.qty ?? 1)))),
    }))
    .filter((item) => item.name && Number.isFinite(item.price))
  if (!clean.length) return c.json({ error: 'Add at least one menu item to the tab.' }, 422)
  const total = Math.round(clean.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100
  const id = crypto.randomUUID()
  await run(
    c.env.DB,
    `INSERT INTO venue_orders (id, property_id, venue_id, reference, table_id, guest_name, items_json, covers, total, status, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,'open',?)`,
    [id, staff.propertyId, venueId, newReference('VO'), tableId, String(payload.guestName ?? '') || 'Walk-in', JSON.stringify(clean), Math.max(1, Number(payload.covers ?? 1)), total, nowISO()],
  )
  await audit(c.env.DB, staff.propertyId, staff.name, 'order.opened', 'venue_order', id, `${clean.length} item(s) · ${total}`)
  return c.json({ ok: true, id, total })
})

diningRoutes.patch('/restaurant/orders/:id', requireStaff(['dining']), async (c) => {
  const payload = await body(c.req.raw)
  if (!payload) return badJson()
  const status = String(payload.status ?? '')
  if (!['open', 'served', 'paid', 'void'].includes(status)) return c.json({ error: 'Unknown tab status.' }, 422)
  const staff = c.get('staff')
  const id = c.req.param('id')
  await run(c.env.DB, 'UPDATE venue_orders SET status = ? WHERE id = ? AND property_id = ?', [status, id, staff.propertyId])
  await audit(c.env.DB, staff.propertyId, staff.name, 'order.updated', 'venue_order', id, status)
  return c.json({ ok: true })
})
