import { Hono } from 'hono'

import { sameOrigin } from '../../auth'
import type { Vars } from '../../auth'
import type { Env } from '../../db'
import { dashboardRoutes } from './dashboard'
import { diningRoutes } from './dining'
import { experienceRoutes } from './experiences'
import { financeRoutes } from './finance'
import { guestRoutes } from './guests'
import { housekeepingRoutes } from './housekeeping'
import { maintenanceRoutes } from './maintenance'
import { operationsRoutes } from './operations'
import { reportRoutes } from './reports'
import { reservationRoutes } from './reservations'
import { roomRoutes } from './rooms'
import { settingsRoutes } from './settings'
import { spaRoutes } from './spa'
import { teamRoutes } from './team'
import { venueRoutes } from './venues'

export const adminRoutes = new Hono<{ Bindings: Env; Variables: Vars }>()

adminRoutes.route('/', dashboardRoutes)
adminRoutes.route('/', reservationRoutes)
adminRoutes.route('/', roomRoutes)
adminRoutes.route('/', housekeepingRoutes)
adminRoutes.route('/', maintenanceRoutes)
adminRoutes.route('/', guestRoutes)
adminRoutes.route('/', diningRoutes)
adminRoutes.route('/', spaRoutes)
adminRoutes.route('/', experienceRoutes)
adminRoutes.route('/', financeRoutes)
adminRoutes.route('/', reportRoutes)
adminRoutes.route('/', settingsRoutes)
adminRoutes.route('/', teamRoutes)
adminRoutes.route('/', venueRoutes)
adminRoutes.route('/', operationsRoutes)

// CSRF-ish same origin for mutations
adminRoutes.use('*', async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD') return next()
  return sameOrigin(c, next)
})
