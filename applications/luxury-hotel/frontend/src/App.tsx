import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router'

import { AdminApp } from './admin/AdminApp'
import { ScrollProgress } from './components/Atmosphere'
import { Footer } from './components/Footer'
import { MenuProvider } from './components/MenuDrawer'
import { ToastProvider } from './components/Toast'
import { CurrencyProvider } from './lib/currency'
import { RatesProvider } from './lib/rates'
import { StaysProvider } from './lib/stays'
import { Booking } from './pages/Booking'
import { Contact } from './pages/Contact'
import { Dining } from './pages/Dining'
import { Experiences } from './pages/Experiences'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { Offers } from './pages/Offers'
import { RoomDetail } from './pages/RoomDetail'
import { Rooms } from './pages/Rooms'
import { Spa } from './pages/Spa'
import { Stays } from './pages/Stays'

const Styleguide = lazy(() => import('./pages/Styleguide').then((m) => ({ default: m.Styleguide })))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname])
  return null
}

function Pages() {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.main
        id="main"
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="flex-1"
      >
        <Routes location={location}>
          <Route index element={<Home />} />
          <Route path="rooms" element={<Rooms />} />
          <Route path="rooms/:slug" element={<RoomDetail />} />
          <Route path="booking" element={<Booking />} />
          <Route path="stays" element={<Stays />} />
          <Route path="dining" element={<Dining />} />
          <Route path="spa" element={<Spa />} />
          <Route path="experiences" element={<Experiences />} />
          <Route path="offers" element={<Offers />} />
          <Route path="contact" element={<Contact />} />
          <Route
            path="styleguide"
            element={
              <Suspense fallback={<div className="skeleton m-10 h-[60svh]" aria-label="Loading style guide" />}>
                <Styleguide />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </motion.main>
    </AnimatePresence>
  )
}

function Shell() {
  const location = useLocation()
  const isAdmin = location.pathname.startsWith('/admin')
  return (
    <div className="flex min-h-svh flex-col">
      {isAdmin ? (
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      ) : (
        <>
          <ScrollProgress />
          <Pages />
        </>
      )}
      {!isAdmin && <Footer />}
    </div>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <CurrencyProvider>
          <RatesProvider>
          <StaysProvider>
            <ToastProvider>
              <MenuProvider>
                <ScrollToTop />
                <a href="#main" className="sr-only z-[100] rounded-[var(--radius-xs)] bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
                  Skip to content
                </a>
                <Shell />
              </MenuProvider>
            </ToastProvider>
          </StaysProvider>
          </RatesProvider>
        </CurrencyProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
