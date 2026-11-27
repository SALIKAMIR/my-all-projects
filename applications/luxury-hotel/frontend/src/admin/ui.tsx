import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUpRight,
  BarChart3,
  BedDouble,
  CalendarDays,
  Car,
  Coffee,
  ChevronLeft,
  Command,
  Compass,
  LayoutDashboard,
  LayoutGrid,
  Leaf,
  LogOut,
  Menu,
  Music,
  Plus,
  Search,
  Settings as SettingsIcon,
  Sparkles,
  UserCog,
  Users,
  Utensils,
  Wallet,
  Wrench,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { cx } from '../lib/cx'

/* ------------------------------------------------------------------ *
 * Shell — the management application's frame: a quiet rail, a lit top
 * bar and a command palette. Everything below it is plain components
 * so pages stay short and consistent.
 * ------------------------------------------------------------------ */

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; hint: string }
type NavGroup = { label: string; accent: string; items: NavItem[] }

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    accent: '#4fd1c5',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, hint: 'Today at a glance' },
      { to: '/admin/reports', label: 'Reports', icon: BarChart3, hint: 'Occupancy, sources, revenue' },
    ],
  },
  {
    label: 'Front desk',
    accent: '#5aa9ff',
    items: [
      { to: '/admin/reservations', label: 'Reservations', icon: CalendarDays, hint: 'Bookings, check-in and out' },
      { to: '/admin/rack', label: 'Room rack', icon: LayoutGrid, hint: 'Fourteen nights per room' },
      { to: '/admin/guests', label: 'Guests', icon: Users, hint: 'Profiles and stay history' },
    ],
  },
  {
    label: 'Rooms',
    accent: '#8b7bff',
    items: [
      { to: '/admin/rooms', label: 'Rooms & rates', icon: BedDouble, hint: 'Prices, keys and availability' },
      { to: '/admin/housekeeping', label: 'Housekeeping', icon: Sparkles, hint: 'Cleaning board' },
      { to: '/admin/maintenance', label: 'Maintenance', icon: Wrench, hint: 'Repairs and blocks' },
    ],
  },
  {
    label: 'Eating & drinking',
    accent: '#ff8f6b',
    items: [
      { to: '/admin/restaurant', label: 'Restaurant', icon: Utensils, hint: 'Floor plan, covers, menu' },
      { to: '/admin/cafe', label: 'Café & bar', icon: Coffee, hint: 'Counter, terrace and tabs' },
    ],
  },
  {
    label: 'Leisure & grounds',
    accent: '#ffd166',
    items: [
      { to: '/admin/spa', label: 'Spa & wellness', icon: Leaf, hint: 'Treatments and therapists' },
      { to: '/admin/experiences', label: 'Activities', icon: Compass, hint: 'Guided outings' },
      { to: '/admin/entertainment', label: 'Entertainment', icon: Music, hint: 'Programme and ticket sales' },
      { to: '/admin/parking', label: 'Parking & valet', icon: Car, hint: 'Bays, vehicles and charges' },
    ],
  },
  {
    label: 'Business',
    accent: '#d9b678',
    items: [
      { to: '/admin/finance', label: 'Finance', icon: Wallet, hint: 'Folios, payments, invoices' },
      { to: '/admin/team', label: 'Team & rota', icon: UserCog, hint: 'Staff, departments, shifts' },
      { to: '/admin/settings', label: 'Settings', icon: SettingsIcon, hint: 'Property, rates, team' },
    ],
  },
]

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items)

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pms:rail') === 'collapsed')
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem('pms:rail', c ? 'expanded' : 'collapsed')
      return !c
    })
  }
  return { collapsed, toggle }
}

export function Shell({ children, staff }: { children: ReactNode; staff?: any }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { collapsed, toggle } = useCollapsed()
  const [mobile, setMobile] = useState(false)
  const [palette, setPalette] = useState(false)

  const active = useMemo(
    () => ALL_ITEMS.find((i) => (i.to === '/admin' ? location.pathname === '/admin' : location.pathname.startsWith(i.to))),
    [location.pathname],
  )

  useEffect(() => setMobile(false), [location.pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
      if (e.key === 'Escape') setPalette(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const signOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } })
    } catch {}
    navigate('/admin/login')
    window.location.reload()
  }

  return (
    <div className="pms min-h-svh">
      <div className="pms-ambient" aria-hidden />
      <div className="pms-grid" aria-hidden />
      <Spotlight />
      <div className="pms-grain" aria-hidden />

      <div className="relative z-[2] flex min-h-svh">
        {/* Desktop rail */}
        <aside
          className={cx(
            'sticky top-0 hidden h-svh shrink-0 flex-col border-r border-white/[0.06] bg-abyss/55 backdrop-blur-xl transition-[width] duration-300 lg:flex',
            collapsed ? 'w-[78px]' : 'w-[252px]',
          )}
        >
          <div className={cx('flex h-[72px] items-center gap-3 px-5', collapsed && 'justify-center px-0')}>
            <div className="relative grid size-9 shrink-0 place-items-center">
              <span className="absolute inset-0 rounded-xl bg-gradient-to-br from-glow/25 to-glow-2/20 blur-[6px]" />
              <span className="relative grid size-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] font-display text-[17px] text-gold">E</span>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-display text-[17px] leading-none tracking-wide text-white">ESSENZIAT</div>
                <div className="mt-1 truncate text-[9px] uppercase tracking-[0.24em] text-white/35">Hospitality OS</div>
              </div>
            )}
          </div>

          <nav className="pms-scroll flex-1 overflow-y-auto px-3 pb-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="mb-5">
                {!collapsed && (
                  <p className="mb-1.5 flex items-center gap-1.5 px-2 text-[9px] uppercase tracking-[0.22em] text-white/25">
                    <span className="size-1 rounded-full" style={{ background: group.accent, boxShadow: `0 0 8px ${group.accent}` }} />
                    {group.label}
                  </p>
                )}
                {collapsed && <div className="mx-auto mb-2 h-px w-6 bg-white/10" />}
                <ul className="grid gap-0.5">
                  {group.items.map((item) => {
                    const isActive = active?.to === item.to
                    return (
                      <li key={item.to}>
                        <Link
                          to={item.to}
                          data-active={isActive}
                          title={collapsed ? item.label : undefined}
                          className={cx('pms-nav-item', collapsed && 'justify-center px-0 py-2.5')}
                        >
                          <item.icon className={cx('size-[17px] shrink-0', isActive ? 'text-glow' : 'text-white/45')} strokeWidth={1.6} />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                          {!collapsed && isActive && <span className="ml-auto size-1.5 rounded-full bg-glow shadow-[0_0_10px_#4fd1c5]" />}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </nav>

          <div className="border-t border-white/[0.06] p-3">
            <button
              type="button"
              onClick={toggle}
              className={cx('pms-nav-item w-full', collapsed && 'justify-center px-0')}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            >
              <ChevronLeft className={cx('size-4 transition-transform duration-300', collapsed && 'rotate-180')} strokeWidth={1.6} />
              {!collapsed && <span>Collapse</span>}
            </button>
          </div>
        </aside>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobile && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobile(false)}
              />
              <motion.aside
                className="pms fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-white/10 bg-abyss/95 backdrop-blur-2xl lg:hidden"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'spring', stiffness: 320, damping: 34 }}
              >
                <div className="flex h-[72px] items-center justify-between px-5">
                  <div>
                    <div className="font-display text-[17px] tracking-wide text-white">ESSENZIAT</div>
                    <div className="text-[9px] uppercase tracking-[0.24em] text-white/35">Hospitality OS</div>
                  </div>
                  <button type="button" onClick={() => setMobile(false)} aria-label="Close navigation" className="grid size-9 place-items-center rounded-lg border border-white/10 text-white/60">
                    <X className="size-4" />
                  </button>
                </div>
                <nav className="pms-scroll flex-1 overflow-y-auto px-3 pb-6">
                  {NAV_GROUPS.map((group) => (
                    <div key={group.label} className="mb-5">
                      <p className="mb-1.5 flex items-center gap-1.5 px-2 text-[9px] uppercase tracking-[0.22em] text-white/25">
                        <span className="size-1 rounded-full" style={{ background: group.accent, boxShadow: `0 0 8px ${group.accent}` }} />
                        {group.label}
                      </p>
                      <ul className="grid gap-0.5">
                        {group.items.map((item) => (
                          <li key={item.to}>
                            <Link to={item.to} data-active={active?.to === item.to} className="pms-nav-item">
                              <item.icon className="size-[17px] text-white/45" strokeWidth={1.6} />
                              <span>{item.label}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </nav>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-void/70 backdrop-blur-xl">
            <div className="flex h-[72px] items-center gap-3 px-4 md:px-7">
              <button type="button" onClick={() => setMobile(true)} className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 text-white/70 lg:hidden" aria-label="Open navigation">
                <Menu className="size-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/30">
                  <span>{NAV_GROUPS.find((g) => g.items.some((i) => i.to === active?.to))?.label ?? 'Workspace'}</span>
                  <span className="size-1 rounded-full bg-white/20" />
                  <span className="truncate">{active?.hint}</span>
                </div>
                <h1 className="truncate font-display text-[22px] leading-tight text-white md:text-[24px]">{active?.label ?? 'Workspace'}</h1>
              </div>

              <div className="ml-auto flex items-center gap-2 md:gap-3">
                <button
                  type="button"
                  onClick={() => setPalette(true)}
                  className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[12px] text-white/45 transition hover:border-white/15 hover:text-white/75 md:flex"
                >
                  <Search className="size-3.5" />
                  <span>Jump to…</span>
                  <kbd className="ml-2 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-white/40">⌘K</kbd>
                </button>
                <div className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[11px] text-white/45 sm:flex">
                  <span className="size-1.5 animate-pulse rounded-full bg-positive shadow-[0_0_8px_#5fd39b]" />
                  Live
                </div>
                <Link
                  to="/admin/reservations"
                  className="hidden items-center gap-1.5 rounded-lg border border-glow/30 bg-glow/10 px-3 py-2 text-[12px] text-glow transition hover:bg-glow/15 sm:flex"
                >
                  <Plus className="size-3.5" /> New booking
                </Link>
                <div className="flex items-center gap-2.5 border-l border-white/[0.07] pl-2 md:pl-3">
                  <div className="grid size-9 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-glow/25 to-glow-2/25 text-[12px] font-medium text-white">
                    {(staff?.name ?? 'Staff').split(' ').map((s: string) => s[0]).slice(0, 2).join('')}
                  </div>
                  <div className="hidden leading-tight xl:block">
                    <div className="text-[12px] text-white/85">{staff?.name ?? 'Staff'}</div>
                    <div className="text-[10px] uppercase tracking-wider text-white/35">{String(staff?.role ?? 'front desk').replace(/_/g, ' ')}</div>
                  </div>
                  <button type="button" onClick={signOut} className="grid size-8 place-items-center rounded-lg text-white/35 transition hover:bg-white/5 hover:text-white/80" aria-label="Sign out" title="Sign out">
                    <LogOut className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1560px] flex-1 px-4 pb-20 pt-6 md:px-7 md:pt-8">{children}</main>
        </div>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  )
}

/** A soft teal pool of light that follows the pointer across the workspace. */
function Spotlight() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.matchMedia('(pointer: coarse)').matches) return
    let raf = 0
    let x = 0
    let y = 0
    const onMove = (e: PointerEvent) => {
      x = e.clientX
      y = e.clientY
      if (raf) return
      raf = requestAnimationFrame(() => {
        ref.current?.style.setProperty('--x', `${x}px`)
        ref.current?.style.setProperty('--y', `${y}px`)
        raf = 0
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[1] hidden lg:block"
      style={{ background: 'radial-gradient(560px circle at var(--x, 50%) var(--y, 0%), rgb(79 209 197 / 0.07), transparent 66%)' }}
    />
  )
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [cursor, setCursor] = useState(0)
  const results = ALL_ITEMS.filter((i) => `${i.label} ${i.hint}`.toLowerCase().includes(q.toLowerCase()))

  useEffect(() => {
    if (open) {
      setQ('')
      setCursor(0)
    }
  }, [open])

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="pms-card w-full max-w-xl overflow-hidden"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
              <Command className="size-4 text-glow" />
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setCursor(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setCursor((c) => Math.min(results.length - 1, c + 1))
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setCursor((c) => Math.max(0, c - 1))
                  }
                  if (e.key === 'Enter' && results[cursor]) go(results[cursor].to)
                }}
                placeholder="Search the management system…"
                className="w-full bg-transparent text-[14px] text-white placeholder:text-white/30 focus:outline-none"
              />
              <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-white/30">esc</kbd>
            </div>
            <ul className="max-h-[340px] overflow-y-auto p-2">
              {results.map((item, i) => (
                <li key={item.to}>
                  <button
                    type="button"
                    onMouseEnter={() => setCursor(i)}
                    onClick={() => go(item.to)}
                    className={cx('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left', i === cursor ? 'bg-white/[0.07]' : '')}
                  >
                    <item.icon className={cx('size-4', i === cursor ? 'text-glow' : 'text-white/40')} strokeWidth={1.6} />
                    <span className="text-[13px] text-white/85">{item.label}</span>
                    <span className="ml-auto text-[11px] text-white/30">{item.hint}</span>
                  </button>
                </li>
              ))}
              {!results.length && <li className="px-3 py-8 text-center text-[13px] text-white/35">Nothing matches “{q}”.</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ------------------------------- surfaces ------------------------------- */

export function Card({ children, className = '', hover = false }: { children: ReactNode; className?: string; hover?: boolean }) {
  return <div className={cx('pms-card', hover && 'pms-card-hover', className)}>{children}</div>
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cx('pms-card overflow-hidden', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-5 py-4">
          <div>
            {title && <h2 className="font-display text-[18px] leading-tight text-white">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[12px] text-white/40">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={cx('p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

/* ------------------------------- controls ------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    'border border-glow/35 bg-gradient-to-b from-glow/25 to-glow/10 text-glow shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_8px_24px_-12px_rgb(79_209_197/0.65)] hover:from-glow/30 hover:to-glow/15',
  secondary: 'border border-white/12 bg-white/[0.04] text-white/80 hover:border-white/20 hover:bg-white/[0.07] hover:text-white',
  ghost: 'border border-transparent text-white/55 hover:bg-white/[0.05] hover:text-white',
  danger: 'border border-negative/30 bg-negative/10 text-negative hover:bg-negative/15',
  success: 'border border-positive/30 bg-positive/10 text-positive hover:bg-positive/15',
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  type = 'button',
  size = 'md',
  className,
  icon,
  ...rest
}: {
  children: ReactNode
  onClick?: () => void
  variant?: ButtonVariant
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  size?: 'sm' | 'md'
  className?: string
  icon?: ReactNode
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type' | 'disabled' | 'className'>) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all duration-200 active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' ? 'px-2.5 py-1.5 text-[11.5px]' : 'px-3.5 py-2 text-[12.5px]',
        buttonStyles[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}

export function IconButton({ label, onClick, children, className }: { label: string; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cx('grid size-8 place-items-center rounded-lg border border-white/10 text-white/50 transition hover:border-white/20 hover:text-white', className)}>
      {children}
    </button>
  )
}

const fieldBase =
  'w-full rounded-lg border border-white/10 bg-void/60 px-3 py-2 text-[13px] text-white placeholder:text-white/25 transition focus:border-glow/50 focus:bg-void/80 focus:outline-none focus:ring-2 focus:ring-glow/15'

export function Input({ label, hint, className, ...props }: any) {
  return (
    <label className="block text-[12px]">
      {label && <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">{label}</span>}
      <input {...props} className={cx(fieldBase, className)} />
      {hint && <span className="mt-1 block text-[11px] text-white/30">{hint}</span>}
    </label>
  )
}

export function Select({ label, children, className, ...props }: any) {
  return (
    <label className="block text-[12px]">
      {label && <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">{label}</span>}
      <select {...props} className={cx(fieldBase, 'appearance-none bg-[right_0.7rem_center] pr-8', className)}>
        {children}
      </select>
    </label>
  )
}

export function Textarea({ label, className, ...props }: any) {
  return (
    <label className="block text-[12px]">
      {label && <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">{label}</span>}
      <textarea {...props} className={cx(fieldBase, 'min-h-24 resize-y', className)} />
    </label>
  )
}

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('mb-5 flex flex-wrap items-center gap-2.5', className)}>{children}</div>
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label?: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.07] bg-void/50 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'relative rounded-lg px-3 py-1.5 text-[11.5px] capitalize transition',
            value === o.value ? 'text-white' : 'text-white/40 hover:text-white/70',
          )}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${label ?? 'x'}`} className="absolute inset-0 rounded-lg border border-white/10 bg-white/[0.07] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/* -------------------------------- data --------------------------------- */

const STATUS_TONES: Record<string, string> = {
  confirmed: 'border-glow/30 bg-glow/10 text-glow',
  checked_in: 'border-glow-2/30 bg-glow-2/10 text-[#b9afff]',
  checked_out: 'border-white/10 bg-white/5 text-white/50',
  pending: 'border-gold/30 bg-gold/10 text-gold',
  cancelled: 'border-negative/25 bg-negative/10 text-negative',
  no_show: 'border-negative/20 bg-negative/5 text-[#ff9d92]',
  clean: 'border-positive/25 bg-positive/10 text-positive',
  inspected: 'border-glow/25 bg-glow/10 text-glow',
  dirty: 'border-gold/25 bg-gold/10 text-gold',
  occupied: 'border-glow-2/25 bg-glow-2/10 text-[#b9afff]',
  vacant: 'border-white/10 bg-white/5 text-white/50',
  out_of_order: 'border-negative/25 bg-negative/10 text-negative',
  open: 'border-gold/25 bg-gold/10 text-gold',
  in_progress: 'border-glow/25 bg-glow/10 text-glow',
  resolved: 'border-positive/25 bg-positive/10 text-positive',
  done: 'border-positive/25 bg-positive/10 text-positive',
  seated: 'border-azure/30 bg-azure/10 text-azure',
  completed: 'border-positive/25 bg-positive/10 text-positive',
  free: 'border-positive/30 bg-positive/10 text-positive',
  reserved: 'border-citrus/35 bg-citrus/10 text-citrus',
  served: 'border-azure/30 bg-azure/10 text-azure',
  paid: 'border-positive/30 bg-positive/10 text-positive',
  void: 'border-white/10 bg-white/5 text-white/40',
  blocked: 'border-negative/30 bg-negative/10 text-negative',
  active: 'border-positive/30 bg-positive/10 text-positive',
  closed: 'border-white/10 bg-white/5 text-white/45',
  available: 'border-positive/30 bg-positive/10 text-positive',
    unavailable: 'border-white/10 bg-white/5 text-white/40',
  doors:
 'border-citrus/35 bg-citrus/10 text-citrus',
  live: 'border-coral/35 bg-coral/10 text-coral',
  sold_out: 'border-citrus/35 bg-citrus/10 text-citrus',
  requested: 'border-gold/25 bg-gold/10 text-gold',
  scheduled: 'border-glow-2/25 bg-glow-2/10 text-[#b9afff]',
  urgent: 'border-negative/30 bg-negative/10 text-negative',
  high: 'border-gold/30 bg-gold/10 text-gold',
  normal: 'border-white/10 bg-white/5 text-white/55',
  low: 'border-white/10 bg-white/5 text-white/40',
}

export function Badge({ children, tone, className }: { children: ReactNode; tone?: string; className?: string }) {
  const key = String(tone ?? children).toLowerCase()
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-medium capitalize', STATUS_TONES[key] ?? 'border-white/10 bg-white/5 text-white/55', className)}>
      <span className="size-1 rounded-full bg-current" />
      {String(children).replace(/_/g, ' ')}
    </span>
  )
}

export function Table({ columns, rows, onRowClick }: { columns: string[]; rows: any[]; onRowClick?: (row: any) => void }) {
  return (
    <div className="pms-scroll -mx-1 overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-white/[0.07] text-left">
            {columns.map((c) => (
              <th key={c} className="px-3 py-2.5 text-[10px] font-medium uppercase tracking-[0.14em] text-white/30">
                {c.replace(/_/g, ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.id ?? i}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.035]', onRowClick && 'cursor-pointer')}
            >
              {columns.map((c) => (
                <td key={c} className="px-3 py-3 text-white/70 first:text-white/85">
                  {r[c] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <EmptyState title="Nothing here yet" hint="Records will appear as they are created." />}
    </div>
  )
}

export function Kpi({ label, value, hint, icon, tone = 'teal', spark }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'teal' | 'violet' | 'gold' | 'coral' | 'azure' | 'citrus' | 'rose'; spark?: ReactNode }) {
  const glow = {
    teal: 'from-glow/20',
    violet: 'from-glow-2/20',
    gold: 'from-gold/20',
    coral: 'from-coral/25',
    azure: 'from-azure/25',
    citrus: 'from-citrus/25',
    rose: 'from-rose/25',
  }[tone]
  return (
    <div className="pms-card pms-card-hover group relative overflow-hidden p-4">
      <span className={cx('pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-gradient-to-br to-transparent blur-2xl transition-opacity duration-500 group-hover:opacity-100 opacity-60', glow)} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.18em] text-white/35">{label}</p>
          <p className="mt-2 font-display text-[27px] leading-none text-white">{value}</p>
          {hint && <p className="mt-2 text-[11px] text-white/35">{hint}</p>}
        </div>
        {icon && <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-white/50">{icon}</span>}
      </div>
      {spark && <div className="relative mt-3 opacity-80">{spark}</div>}
    </div>
  )
}

export function EmptyState({ title, hint, icon, action }: { title: string; hint?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-white/[0.08] px-6 py-10 text-center">
      {icon && <div className="mb-3 text-white/20">{icon}</div>}
      <p className="text-[13px] text-white/55">{title}</p>
      {hint && <p className="mt-1 max-w-sm text-[11.5px] text-white/30">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="pms fixed inset-y-0 right-0 z-[61] flex w-full max-w-[540px] flex-col border-l border-white/10 bg-abyss/95 shadow-[-40px_0_80px_-30px_rgb(0_0_0/0.9)] backdrop-blur-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <header className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-6 py-5">
              <div>
                <h2 className="font-display text-[22px] text-white">{title}</h2>
                {subtitle && <p className="mt-1 text-[12px] text-white/40">{subtitle}</p>}
              </div>
              <button type="button" onClick={onClose} aria-label="Close panel" className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 text-white/50 transition hover:text-white">
                <X className="size-4" />
              </button>
            </header>
            <div className="pms-scroll flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <footer className="border-t border-white/[0.07] px-6 py-4">{footer}</footer>}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

export function KeyValue({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-3">
      {items.map((i) => (
        <div key={i.label} className="flex items-start justify-between gap-6 border-b border-white/[0.05] pb-3 last:border-0">
          <dt className="text-[11px] uppercase tracking-[0.12em] text-white/35">{i.label}</dt>
          <dd className="max-w-[62%] text-right text-[13px] text-white/80">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ExportLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="inline-flex items-center gap-1 text-[11.5px] text-glow/80 transition hover:text-glow">
      {children}
      <ArrowUpRight className="size-3" />
    </a>
  )
}
