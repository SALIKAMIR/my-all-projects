import { ArrowRight, LayoutDashboard } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { NAV } from '@shared/content'
import { cx } from '../lib/cx'
import { CurrencySwitch } from './CurrencySwitch'
import { Logo } from './Logo'
import { MenuIcon } from './MenuIcon'
import { useMenu } from './MenuDrawer'

const item = 'eyebrow !text-[14px] !tracking-[0.045em] rounded-[var(--radius-xs)] transition-opacity duration-[var(--duration-fast)] hover:opacity-70'

/**
 * The bar inside the hero frame: Menu | currency … wordmark … Contacts | Booking →.
 * Hairline dividers run the full height, as in the reference.
 */
export function Nav({ tone = 'light', className }: { tone?: 'light' | 'ink'; className?: string }) {
  const { open, isOpen } = useMenu()
  const light = tone === 'light'
  const divider = light ? 'border-white/22' : 'border-line'
  return (
    <header className={cx('relative z-20 flex h-[64px] items-stretch md:h-[79px]', light ? 'on-dark text-white' : 'text-ink', className)}>
      <div className={cx('flex items-center pl-4 md:w-[189px] md:border-r md:pl-[63px]', divider)}>
        <button type="button" onClick={open} aria-expanded={isOpen} aria-haspopup="dialog" className={cx(item, 'inline-flex min-h-11 items-center gap-[19px] px-1 md:-ml-1')}>
          <MenuIcon className="mt-px" />
          <span className="hidden sm:inline">{NAV.menu}</span>
          <span className="sr-only sm:hidden">{NAV.menu}</span>
        </button>
      </div>
      <div className="hidden items-center pl-[54px] xl:flex">
        <CurrencySwitch tone={tone} />
      </div>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <Logo />
      </div>
      <div className="ml-auto hidden items-center gap-5 pr-[40px] xl:flex">
        <Link to="/contact" className={cx(item, 'inline-flex min-h-10 items-center px-0.5')}>
          {NAV.contacts}
        </Link>
        <Link
          to="/admin"
          className={cx(
            'inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11.5px] uppercase tracking-[0.08em] transition',
            light
              ? 'border-white/35 text-white/90 hover:border-white hover:bg-white/10'
              : 'border-line-strong text-ink hover:border-ink hover:bg-ink hover:text-white',
          )}
        >
          <LayoutDashboard className="size-3.5" strokeWidth={1.6} aria-hidden />
          Management
        </Link>
      </div>
      <Link
        to="/booking"
        className={cx('group ml-auto flex items-center justify-end gap-6 pr-4 md:w-[189px] md:justify-between md:border-l md:pr-[40px] md:pl-[40px] xl:ml-0 xl:w-[283px] xl:pr-[63px] xl:pl-[61px]', divider, 'focus-visible:outline-offset-[-6px]')}
      >
        <span className={cx(item, 'hidden md:inline')}>{NAV.booking}</span>
        <span className="sr-only md:hidden">{NAV.booking}</span>
        <ArrowRight className="size-[18px] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-soft)] group-hover:translate-x-1" strokeWidth={1.4} aria-hidden />
      </Link>
    </header>
  )
}

/** A solid copy of the nav that slides down once the hero has scrolled away. */
export function StickyNav({ after = 0.85 }: { after?: number }) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const on = () => setShown(window.scrollY > window.innerHeight * after)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [after])
  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          initial={{ y: '-100%' }}
          animate={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-0 top-0 z-40 border-b border-line bg-snow/92 backdrop-blur-md"
        >
          <Nav tone="ink" className="!h-[60px] md:!h-[64px]" />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
