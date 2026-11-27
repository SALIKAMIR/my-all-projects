import { LayoutDashboard, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router'

import { IMAGES, NAV, SITE, type ImageKey } from '@shared/content'
import { cx } from '../lib/cx'
import { ButtonLink } from './Button'
import { CurrencySwitch } from './CurrencySwitch'
import { Logo } from './Logo'
import { useFocusTrap } from './Modal'

type Ctx = { isOpen: boolean; open: () => void; close: () => void }
const MenuContext = createContext<Ctx>({ isOpen: false, open: () => {}, close: () => {} })
export const useMenu = () => useContext(MenuContext)

export function MenuProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const open = useCallback(() => setOpen(true), [])
  const close = useCallback(() => setOpen(false), [])
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  return (
    <MenuContext.Provider value={{ isOpen, open, close }}>
      {children}
      {createPortal(<AnimatePresence>{isOpen && <MenuPanel onClose={close} />}</AnimatePresence>, document.body)}
    </MenuContext.Provider>
  )
}

/** Full-screen menu over smoked glass, with a photo preview of the hovered page. */
function MenuPanel({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const [preview, setPreview] = useState<ImageKey>(NAV.links.find((l) => l.to === pathname)?.image ?? 'hero')
  useFocusTrap(true, ref, onClose)
  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="on-dark fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-dusk/80 text-white backdrop-blur-2xl focus:outline-none"
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/15 px-4 md:h-[79px] md:px-[63px]">
        <button type="button" onClick={onClose} data-autofocus className="eyebrow inline-flex min-h-11 items-center gap-3 rounded-[var(--radius-xs)] px-1 !text-[14px] hover:opacity-70">
          <X className="size-4" strokeWidth={1.5} aria-hidden />
          Close
        </button>
        <Logo />
        <CurrencySwitch className="hidden sm:inline-flex" />
        <span className="w-11 sm:hidden" aria-hidden />
      </div>
      <div className="grid flex-1 gap-10 px-4 py-8 md:grid-cols-[1.1fr_1fr] md:gap-16 md:px-[63px] md:py-14">
        <nav aria-label="Main">
          <ol className="flex flex-col">
            {NAV.links.map((l, i) => (
              <motion.li
                key={l.to}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06 + i * 0.04, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  to={l.to}
                  aria-current={pathname === l.to ? 'page' : undefined}
                  onMouseEnter={() => setPreview(l.image)}
                  onFocus={() => setPreview(l.image)}
                  className={cx(
                    'group flex items-baseline gap-5 rounded-[var(--radius-xs)] border-b border-white/10 py-2.5 transition-colors md:py-3',
                    pathname === l.to ? 'text-white' : 'text-white/80 hover:text-white',
                  )}
                >
                  <span className="caps w-6 text-white/60 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  <span className="font-display-italic text-[34px] leading-tight transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-soft)] group-hover:translate-x-2 md:text-[46px]">
                    {l.label}
                  </span>
                </Link>
              </motion.li>
            ))}
          </ol>
        </nav>
        <div className="hidden flex-col gap-8 md:flex">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-xs)]">
            <AnimatePresence initial={false}>
              <motion.img
                key={preview}
                src={IMAGES[preview].src}
                alt=""
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 size-full object-cover"
              />
            </AnimatePresence>
          </div>
          <div className="grid grid-cols-2 gap-6 text-[15px] text-white/80">
            <address className="not-italic">
              {SITE.address.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </address>
            <div className="flex flex-col">
              <a href={SITE.phoneHref} className="inline-flex min-h-10 items-center rounded-[var(--radius-xs)] hover:text-white">
                {SITE.phone}
              </a>
              <a href={`mailto:${SITE.email}`} className="inline-flex min-h-10 items-center rounded-[var(--radius-xs)] hover:text-white">
                {SITE.email}
              </a>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-4 md:hidden">
          <CurrencySwitch />
          <ButtonLink to="/booking" variant="light">
            Book a stay
          </ButtonLink>
        </div>
        <Link
          to="/admin"
          className="group flex items-center justify-between gap-4 border-t border-white/15 pt-5 md:col-span-2 md:mt-2 md:pt-7"
        >
          <span>
            <span className="caps block text-white/50">Staff workspace</span>
            <span className="mt-1 block font-display text-[26px] leading-tight text-white md:text-[30px]">Hotel management</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-[12px] uppercase tracking-[0.08em] text-white transition group-hover:border-white group-hover:bg-white group-hover:text-ink">
            <LayoutDashboard className="size-3.5" strokeWidth={1.7} aria-hidden />
            Enter
          </span>
        </Link>
      </div>
    </motion.div>
  )
}
