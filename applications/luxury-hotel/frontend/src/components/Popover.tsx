import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { cx } from '../lib/cx'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useFocusTrap } from './Modal'

/**
 * A trigger and a floating panel. Click outside or Esc closes it and returns
 * focus to the trigger. `placement="top"` opens upward (used in the hero bar).
 */
export function Popover({
  trigger,
  children,
  placement = 'bottom',
  align = 'start',
  className,
  panelClassName,
  open: controlled,
  onOpenChange,
  label,
  sheet = false,
}: {
  trigger: (props: { open: boolean; toggle: () => void; id: string; ref: React.RefObject<HTMLButtonElement | null> }) => ReactNode
  children: ReactNode | ((close: () => void) => ReactNode)
  placement?: 'top' | 'bottom'
  align?: 'start' | 'end' | 'stretch'
  className?: string
  panelClassName?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  label: string
  /** Below 768px, open as a bottom sheet over the page instead of in place. */
  sheet?: boolean
}) {
  const [uncontrolled, setUncontrolled] = useState(false)
  const open = controlled ?? uncontrolled
  const setOpen = (v: boolean) => {
    if (controlled === undefined) setUncontrolled(v)
    onOpenChange?.(v)
  }
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const narrow = useMediaQuery('(max-width: 767px)')
  const asSheet = sheet && narrow
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (wrap.current?.contains(t) || panelRef.current?.contains(t)) return
      close(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    document.addEventListener('pointerdown', onDown)
    // Capture phase, so Esc closes only this popover and not a dialog around it.
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  })

  return (
    <div ref={wrap} className={cx('relative', className)}>
      {trigger({ open, toggle: () => setOpen(!open), id, ref: triggerRef })}
      {asSheet
        ? createPortal(
            <AnimatePresence>
              {open && (
                <div className="fixed inset-0 z-[75] flex items-end">
                  <motion.div className="absolute inset-0 bg-scrim/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden />
                  <Sheet panelRef={panelRef} id={id} label={label} onClose={() => close(false)}>
                    {typeof children === 'function' ? children(() => close()) : children}
                  </Sheet>
                </div>
              )}
            </AnimatePresence>,
            document.body,
          )
        : null}
      <AnimatePresence>
        {open && !asSheet && (
          <motion.div
            ref={panelRef}
            id={id}
            role="dialog"
            aria-label={label}
            initial={{ opacity: 0, y: placement === 'top' ? 8 : -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: placement === 'top' ? 6 : -6 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={cx(
              'absolute z-50 rounded-[var(--radius-sm)] bg-surface text-ink shadow-[var(--shadow-float)]',
              placement === 'top' ? 'bottom-[calc(100%+14px)]' : 'top-[calc(100%+10px)]',
              align === 'start' && 'left-0',
              align === 'end' && 'right-0',
              align === 'stretch' && 'inset-x-0',
              panelClassName,
            )}
          >
            {typeof children === 'function' ? children(() => close()) : children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** The mobile bottom sheet: focus moves in, Tab stays in, focus returns to the trigger on close. */
function Sheet({ panelRef, id, label, onClose, children }: { panelRef: React.RefObject<HTMLDivElement | null>; id: string; label: string; onClose: () => void; children: ReactNode }) {
  useFocusTrap(true, panelRef, onClose)
  return (
    <motion.div
      ref={panelRef}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="relative max-h-[88svh] w-full overflow-y-auto rounded-t-[var(--radius-md)] bg-surface p-5 pb-7 text-ink shadow-[var(--shadow-float)] focus:outline-none"
    >
      {children}
    </motion.div>
  )
}
