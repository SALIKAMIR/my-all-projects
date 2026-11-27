import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'

import { get } from './api'
import { Shell } from './ui'
import { LoginPage } from './pages/Login'
import { DashboardPage } from './pages/Dashboard'
import { ReservationsPage } from './pages/Reservations'
import { RackPage } from './pages/Rack'
import { RoomsPage } from './pages/Rooms'
import { HousekeepingPage } from './pages/Housekeeping'
import { MaintenancePage } from './pages/Maintenance'
import { GuestsPage } from './pages/Guests'
import { RestaurantPage } from './pages/Restaurant'
import { CafePage } from './pages/Cafe'
import { ParkingPage } from './pages/Parking'
import { EntertainmentPage } from './pages/Entertainment'
import { SpaPage } from './pages/Spa'
import { ExperiencesPage } from './pages/Experiences'
import { FinancePage } from './pages/Finance'
import { ReportsPage } from './pages/Reports'
import { SettingsPage } from './pages/Settings'
import { TeamPage } from './pages/Team'

export function AdminApp() {
  const [auth, setAuth] = useState<{ loading: boolean; staff: any | null }>({ loading: true, staff: null })
  const location = useLocation()

  useEffect(() => {
    get('/api/auth/me')
      .then((d) => setAuth({ loading: false, staff: d.staff }))
      .catch(() => setAuth({ loading: false, staff: null }))
  }, [location.pathname])

  if (auth.loading) {
    return (
      <div className="pms grid min-h-svh place-items-center">
        <div className="pms-ambient" aria-hidden />
        <div className="relative flex flex-col items-center gap-4">
          <div className="relative grid size-12 place-items-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-glow/20" />
            <span className="relative size-3 rounded-full bg-glow shadow-[0_0_18px_#4fd1c5]" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-white/35">Opening the house</p>
        </div>
      </div>
    )
  }

  if (!auth.staff && location.pathname !== '/admin/login') {
    return <Navigate to="/admin/login" replace />
  }

  if (location.pathname === '/admin/login') {
    return <LoginPage onAuth={(s) => setAuth({ loading: false, staff: s })} />
  }

  return (
    <Shell staff={auth.staff}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        >
          <Routes location={location}>
            <Route index element={<DashboardPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="rack" element={<RackPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="housekeeping" element={<HousekeepingPage />} />
            <Route path="maintenance" element={<MaintenancePage />} />
            <Route path="guests" element={<GuestsPage />} />
            <Route path="restaurant" element={<RestaurantPage />} />
            <Route path="dining" element={<RestaurantPage />} />
            <Route path="cafe" element={<CafePage />} />
            <Route path="parking" element={<ParkingPage />} />
            <Route path="entertainment" element={<EntertainmentPage />} />
            <Route path="spa" element={<SpaPage />} />
            <Route path="experiences" element={<ExperiencesPage />} />
            <Route path="finance" element={<FinancePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<div className="pms-card p-10 text-center text-white/50">This page does not exist.</div>} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </Shell>
  )
}
