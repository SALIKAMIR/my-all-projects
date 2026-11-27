import { Hono } from 'hono'

import { todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, getProperty, money, one, type Env } from '../../db'

export const dashboardRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

dashboardRoutes.get('/dashboard', requireStaff(['dashboard']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const today = todayISO()
  const roomStats = await one<{ total: number; occupied: number; ooo: number; clean: number; dirty: number }>(
    db,
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status='occupied' THEN 1 ELSE 0 END) AS occupied,
            SUM(CASE WHEN status='out_of_order' THEN 1 ELSE 0 END) AS ooo,
            SUM(CASE WHEN housekeeping='clean' OR housekeeping='inspected' THEN 1 ELSE 0 END) AS clean,
            SUM(CASE WHEN housekeeping='dirty' THEN 1 ELSE 0 END) AS dirty
       FROM rooms WHERE property_id = ?`,
    [property.id],
  )
  const arrivals = await all<Record<string, unknown>>(
    db,
    `SELECT res.id, res.reference, res.check_in, res.check_out, res.adults, res.children, res.status, res.total, res.currency,
            g.first_name || ' ' || g.last_name AS guest, rt.name AS room_type, rm.number AS room_number
       FROM reservations res JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN room_types rt ON rt.id = rr.room_type_id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE res.property_id = ? AND res.check_in = ? AND res.status IN ('pending','confirmed')
      ORDER BY res.reference`,
    [property.id, today],
  )
  const departures = await all<Record<string, unknown>>(
    db,
    `SELECT res.id, res.reference, res.check_in, res.check_out, res.status, res.total, res.currency,
            g.first_name || ' ' || g.last_name AS guest, rm.number AS room_number
       FROM reservations res JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE res.property_id = ? AND res.check_out = ? AND res.status = 'checked_in'
      ORDER BY res.reference`,
    [property.id, today],
  )
  const inHouse = await all<Record<string, unknown>>(
    db,
    `SELECT res.id, res.reference, res.check_in, res.check_out, res.adults, res.children, res.status, res.balance_due, res.currency,
            g.first_name || ' ' || g.last_name AS guest, rm.number AS room_number
       FROM reservations res JOIN guests g ON g.id = res.guest_id
       LEFT JOIN reservation_rooms rr ON rr.reservation_id = res.id
       LEFT JOIN rooms rm ON rm.id = rr.room_id
      WHERE res.property_id = ? AND res.status = 'checked_in'
      ORDER BY rm.number`,
    [property.id],
  )
  const pendingCount = await one<{ count: number }>(
    db,
    "SELECT COUNT(*) AS count FROM reservations WHERE property_id = ? AND status = 'pending'",
    [property.id],
  )
  const revenue = await one<{ room_revenue: number; occupied_nights: number }>(
    db,
    `SELECT COALESCE(SUM(rr.line_total * 1.0 / rr.nights),0) AS room_revenue,
            COALESCE(SUM(rr.nights),0) AS occupied_nights
       FROM reservation_rooms rr JOIN reservations res ON res.id = rr.reservation_id
      WHERE res.property_id = ? AND res.status IN ('confirmed','checked_in','checked_out')`,
    [property.id],
  )
  const totalRevenue = await one<{ value: number }>(db, 'SELECT COALESCE(SUM(amount),0) AS value FROM folio_charges WHERE voided = 0', [])
  const paymentsToday = await one<{ value: number }>(db, "SELECT COALESCE(SUM(amount),0) AS value FROM payments WHERE date(created_at) = date('now') AND status <> 'failed'", [])
  const deptRevenue = await all<{ department: string; amount: number }>(
    db,
    "SELECT department, COALESCE(SUM(amount),0) AS amount FROM folio_charges WHERE voided = 0 AND department IN ('spa','dining','experiences','transport','other') GROUP BY department",
    [],
  )
  const series = await all<{ night: string; occupied: number; revenue: number }>(
    db,
    `SELECT n.night AS night, COUNT(*) AS occupied, COALESCE(SUM(rr.line_total * 1.0 / rr.nights),0) AS revenue
       FROM reservation_nights n JOIN reservation_rooms rr ON rr.reservation_id = n.reservation_id
       JOIN reservations res ON res.id = n.reservation_id
      WHERE res.property_id = ? AND n.night >= date('now','-13 day') AND res.status IN ('confirmed','checked_in','checked_out')
      GROUP BY n.night ORDER BY n.night`,
    [property.id],
  )
  const hk = await all<{ status: string; count: number }>(
    db,
    'SELECT housekeeping AS status, COUNT(*) AS count FROM rooms WHERE property_id = ? GROUP BY housekeeping',
    [property.id],
  )
  const maintenanceOpen = await one<{ count: number }>(
    db,
    "SELECT COUNT(*) AS count FROM maintenance_requests WHERE property_id = ? AND status IN ('open','in_progress')",
    [property.id],
  )
  const notifications = await all<Record<string, unknown>>(
    db,
    'SELECT id, kind, title, body, created_at, read_at FROM notifications WHERE property_id = ? ORDER BY created_at DESC LIMIT 8',
    [property.id],
  )
  const sellable = Math.max(1, Number(roomStats?.total ?? 0) - Number(roomStats?.ooo ?? 0))
  const occupiedNights = Number(revenue?.occupied_nights ?? 0)
  const roomRevenue = Number(revenue?.room_revenue ?? 0)
  const occupancyPct = Math.round((Number(roomStats?.occupied ?? 0) / sellable) * 100)
  const adr = occupiedNights > 0 ? money(roomRevenue / occupiedNights) : 0
  const revpar = money(roomRevenue / sellable)
  const totalRooms = Number(roomStats?.total ?? 0)

  return c.json({
    property: { id: property.id, name: property.name, currency: property.currency },
    today,
    kpis: {
      occupancyPct,
      availableRooms: totalRooms - Number(roomStats?.occupied ?? 0) - Number(roomStats?.ooo ?? 0),
      occupiedRooms: Number(roomStats?.occupied ?? 0),
      totalRooms,
      outOfOrder: Number(roomStats?.ooo ?? 0),
      arrivals: arrivals.length,
      departures: departures.length,
      inHouse: inHouse.length,
      pendingReservations: Number(pendingCount?.count ?? 0),
      roomRevenue,
      totalRevenue: Number(totalRevenue?.value ?? 0),
      paymentsToday: Number(paymentsToday?.value ?? 0),
      adr,
      revpar,
      cleanRooms: Number(roomStats?.clean ?? 0),
      dirtyRooms: Number(roomStats?.dirty ?? 0),
      maintenanceOpen: Number(maintenanceOpen?.count ?? 0),
    },
    arrivals,
    departures,
    inHouse,
    series: series.map((s) => ({ date: s.night, occupied: Number(s.occupied), revenue: Number(s.revenue) })),
    departmentRevenue: deptRevenue,
    housekeeping: hk,
    notifications,
  })
})
