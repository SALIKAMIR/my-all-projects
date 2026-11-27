import { Hono } from 'hono'

import { addDays, nightsBetween, todayISO } from '../../../../../shared/dates'
import { requireStaff } from '../../auth'
import type { Vars } from '../../auth'
import { all, getProperty, money, one, type Env } from '../../db'

export const reportRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

reportRoutes.get('/reports', requireStaff(['reports']), async (c) => {
  const db = c.env.DB
  const property = await getProperty(db)
  const from = c.req.query('from') ?? addDays(todayISO(), -30)
  const to = c.req.query('to') ?? todayISO()
  const summary = await one<Record<string, unknown>>(
    db,
    `SELECT COUNT(*) AS reservations, COALESCE(SUM(total),0) AS revenue, COALESCE(AVG(total),0) AS avg, COALESCE(SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END),0) AS cancelled
       FROM reservations WHERE property_id = ? AND check_in >= ? AND check_in <= ?`,
    [property.id, from, to],
  )
  const byType = await all<Record<string, unknown>>(
    db,
    `SELECT rt.name, COUNT(*) AS bookings, COALESCE(SUM(res.total),0) AS revenue
       FROM reservations res JOIN reservation_rooms rr ON rr.reservation_id = res.id JOIN room_types rt ON rt.id = rr.room_type_id
      WHERE res.property_id = ? AND res.check_in >= ? AND res.check_in <= ?
      GROUP BY rt.id ORDER BY revenue DESC`,
    [property.id, from, to],
  )
  const bySource = await all<Record<string, unknown>>(
    db,
    `SELECT source, COUNT(*) AS bookings, COALESCE(SUM(total),0) AS revenue FROM reservations WHERE property_id = ? AND check_in >= ? AND check_in <= ? GROUP BY source`,
    [property.id, from, to],
  )
  const payments = await all<Record<string, unknown>>(
    db,
    `SELECT method, COUNT(*) AS count, COALESCE(SUM(amount),0) AS amount FROM payments WHERE property_id = ? AND date(created_at) >= ? AND date(created_at) <= ? GROUP BY method`,
    [property.id, from, to],
  )
  const occupancy = await all<Record<string, unknown>>(
    db,
    `SELECT n.night AS date, COUNT(*) AS occupied FROM reservation_nights n JOIN reservations res ON res.id = n.reservation_id
      WHERE res.property_id = ? AND n.night >= ? AND n.night <= ? AND res.status IN ('confirmed','checked_in','checked_out')
      GROUP BY n.night ORDER BY n.night`,
    [property.id, from, to],
  )
  const totalRooms = await one<{ count: number }>(db, "SELECT COUNT(*) AS count FROM rooms WHERE property_id = ? AND status <> 'out_of_order'", [property.id])
  const nights = nightsBetween(from, to)
  const availableRoomNights = Number(totalRooms?.count ?? 0) * nights
  const occupiedRoomNights = occupancy.reduce((s, r) => s + Number(r.occupied ?? 0), 0)
  const occupancyPct = availableRoomNights > 0 ? Math.round((occupiedRoomNights / availableRoomNights) * 100) : 0
  return c.json({ from, to, summary, byType, bySource, payments, occupancy, occupancyPct, adr: occupiedRoomNights > 0 ? money(Number(summary?.revenue ?? 0) / occupiedRoomNights) : 0, revpar: availableRoomNights > 0 ? money(Number(summary?.revenue ?? 0) / availableRoomNights) : 0 })
})
