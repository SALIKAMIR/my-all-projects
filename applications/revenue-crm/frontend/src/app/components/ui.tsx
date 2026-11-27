import {
  AnimatePresence,
  motion,
} from 'motion/react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'

import { cx } from '../lib/cx'
import { initials, formatCurrency } from '../lib/format'
export { formatCurrency }

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type ButtonSize = 'md' | 'sm' | 'xs' | 'icon' | 'icon-sm'

const buttonBase =
  'relative inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] font-medium transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer shadow-subtle'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] border border-[#3B82F6]/50 shadow-[0_1px_3px_rgba(37,99,235,0.3)]',
  secondary:
    'border border-white/10 bg-[#141C30] text-[#F8FAFC] hover:bg-[#1B2540] hover:border-white/20 dark:border-white/10 dark:bg-[#141C30] dark:text-[#F8FAFC]',
  outline:
    'border border-white/15 bg-transparent text-[#CBD5E1] hover:bg-white/5 hover:text-white',
  ghost:
    'text-[#94A3B8] hover:bg-white/5 hover:text-white shadow-none',
  danger:
    'border border-red-500/50 bg-red-600/90 text-white hover:bg-red-600 shadow-[0_1px_3px_rgba(220,38,38,0.3)]',
}

const buttonSizes: Record<ButtonSize, string> = {
  md: 'h-8.5 px-3.5 text-[13px]',
  sm: 'h-7.5 px-2.5 text-[12px] rounded-[5px]',
  xs: 'h-6.5 px-2 text-[11px] rounded-[4px]',
  icon: 'size-8.5',
  'icon-sm': 'size-7.5 rounded-[5px]',
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  loading,
  children,
  onClick,
  ...rest
}: ComponentPropsWithoutRef<'button'> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  return (
    <button
      type="button"
      className={cx(buttonBase, buttonVariants[variant], buttonSizes[size], className)}
      disabled={loading || rest.disabled}
      onClick={onClick}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin size-3.5" /> : children}
    </button>
  )
}

export const inputClass =
  'h-8.5 w-full min-w-0 rounded-[6px] border border-white/10 bg-[#0E1424] px-3 text-[13px] text-[#F8FAFC] placeholder:text-[#64748B] transition-colors focus:border-[#3B82F6] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]/30 disabled:opacity-50'

export function Input({ className, ...rest }: ComponentPropsWithoutRef<'input'>) {
  return <input className={cx(inputClass, className)} {...rest} />
}

export function Textarea({ className, ...rest }: ComponentPropsWithoutRef<'textarea'>) {
  return <textarea className={cx(inputClass, 'h-auto min-h-[80px] resize-y py-2 leading-relaxed', className)} {...rest} />
}

export function Select({ className, children, ...rest }: ComponentPropsWithoutRef<'select'>) {
  return (
    <span className={cx('relative block', className)}>
      <select className={cx(inputClass, 'appearance-none pr-8 cursor-pointer')} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" />
    </span>
  )
}

export function Checkbox({ className, ...rest }: ComponentPropsWithoutRef<'input'>) {
  return (
    <span className={cx('relative inline-grid size-4 shrink-0 place-items-center', className)}>
      <input
        type="checkbox"
        className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-[4px] border border-white/20 bg-[#0E1424] checked:border-[#2563EB] checked:bg-[#2563EB] disabled:cursor-default"
        {...rest}
      />
      <svg
        viewBox="0 0 16 16"
        className="pointer-events-none relative size-2.5 opacity-0 transition-opacity peer-checked:opacity-100"
        fill="none"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M3.5 8.5l2.8 2.8L12.5 5" />
      </svg>
    </span>
  )
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  const id = useId()
  return (
    <label htmlFor={id} className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-[12px] font-medium text-[#94A3B8]">{label}</span>
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {hint && <span className="text-[11.5px] text-[#64748B]">{hint}</span>}
    </label>
  )
}
const FieldIdContext = createContext<string | undefined>(undefined)
export const useFieldId = () => useContext(FieldIdContext)

type Tone = 'neutral' | 'accent' | 'purple' | 'success' | 'warning' | 'danger' | 'info'
const toneClasses: Record<Tone, string> = {
  neutral: 'bg-white/5 text-[#94A3B8] border border-white/10',
  accent: 'bg-[#3B82F6]/15 text-[#60A5FA] border border-[#3B82F6]/30',
  purple: 'bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/30',
  success: 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30',
  warning: 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/30',
  danger: 'bg-[#EF4444]/15 text-[#F87171] border border-[#EF4444]/30',
  info: 'bg-[#06B6D4]/15 text-[#67E8F9] border border-[#06B6D4]/30',
}

export function Badge({ tone = 'neutral', className, children, dot }: { tone?: Tone; className?: string; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-2 text-[11px] font-semibold tracking-wide', toneClasses[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Avatar({
  name,
  hue,
  src,
  size = 30,
  className,
}: {
  name: string
  hue: number
  src?: string | null
  size?: number
  className?: string
}) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.38)) }
  if (src && !broken) {
    return <img src={src} alt="" onError={() => setBroken(true)} className={cx('shrink-0 rounded-full object-cover', className)} style={style} />
  }
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-subtle', className)}
      style={{ ...style, background: `linear-gradient(135deg, hsl(${hue} 60% 45%), hsl(${hue + 40} 60% 35%))` }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

export function CompanyMark({ name, hue, size = 30, className }: { name: string; hue: number; size?: number; className?: string }) {
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-[6px] font-bold shadow-subtle', className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.42)),
        background: `hsl(${hue} 40% 18%)`,
        color: `hsl(${hue} 80% 75%)`,
        border: `1px solid hsl(${hue} 40% 30%)`,
      }}
      aria-hidden
    >
      {name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-4.5 animate-spin text-[#3B82F6]', className)} />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-[6px] bg-white/5', className)} />
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 grid size-11 place-items-center rounded-lg border border-white/10 bg-[#141C30] text-[#3B82F6] [&_svg]:size-5">{icon}</div>}
      <p className="text-[14px] font-semibold text-[#F8FAFC]">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[12.5px] text-[#94A3B8]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Card({ className, children, ...rest }: ComponentPropsWithoutRef<'section'>) {
  return (
    <section
      className={cx(
        'rounded-[10px] border border-white/10 bg-[#0E1424] shadow-card transition-colors',
        className,
      )}
      {...rest}
    >
      {children}
    </section>
  )
}

function useOverlay(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return ref
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 500,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  width?: number
}) {
  const ref = useOverlay(open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="overlay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal
            aria-label={title}
            className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[12px] border border-white/15 bg-[#0E1424] shadow-modal"
            style={{ maxWidth: width }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
          >
            <header className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-3.5 bg-[#141C30]/50">
              <div>
                <h2 className="text-[15px] font-bold text-[#F8FAFC]">{title}</h2>
                {description && <p className="mt-0.5 text-[12px] text-[#94A3B8]">{description}</p>}
              </div>
              <Button data-close variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose} className="-mr-1.5 -mt-0.5 text-[#64748B] hover:text-white">
                <X className="size-4" />
              </Button>
            </header>
            <div className="scrollbar-thin overflow-y-auto px-5 py-4">{children}</div>
            {footer && <footer className="flex items-center justify-end gap-2 border-t border-white/10 px-5 py-3 bg-[#141C30]/40">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  header,
  width = 540,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  header?: ReactNode
  width?: number
}) {
  const ref = useOverlay(open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="overlay"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.aside
            ref={ref}
            role="dialog"
            aria-modal
            aria-label={title}
            className="absolute inset-y-0 right-0 flex w-[calc(100%-16px)] flex-col overflow-hidden border-l border-white/15 bg-[#0E1424] shadow-modal"
            style={{ maxWidth: width }}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2 }}
          >
            <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5 bg-[#141C30]/50">
              <div className="min-w-0 flex-1">{header ?? <h2 className="truncate text-[15px] font-bold text-[#F8FAFC]">{title}</h2>}</div>
              <Button data-close variant="ghost" size="icon-sm" aria-label="Close" onClick={onClose} className="text-[#64748B] hover:text-white">
                <X className="size-4" />
              </Button>
            </header>
            <div className="scrollbar-thin flex-1 overflow-y-auto">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Delete',
  loading,
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description: string
  confirmLabel?: string
  loading?: boolean
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width={420}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-[#94A3B8]">{description}</p>
    </Dialog>
  )
}

type Toast = { id: number; message: string; tone: 'neutral' | 'danger' | 'success' }
const ToastContext = createContext<(message: string, tone?: Toast['tone']) => void>(() => {})
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((message: string, tone: Toast['tone'] = 'neutral') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, message, tone }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500)
  }, [])

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex flex-col items-center gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              className={cx(
                'pointer-events-auto rounded-[6px] border px-3.5 py-2 text-[13px] font-medium shadow-popover',
                t.tone === 'danger'
                  ? 'border-red-500/30 bg-[#2A1115] text-red-200'
                  : t.tone === 'success'
                  ? 'border-emerald-500/30 bg-[#0E291F] text-emerald-200'
                  : 'border-white/15 bg-[#141C30] text-[#F8FAFC]',
              )}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-[#F8FAFC]">{title}</h1>
        {subtitle && <div className="mt-1 text-[13px] text-[#94A3B8]">{subtitle}</div>}
      </div>
      {actions && <div className="flex items-center gap-2.5">{actions}</div>}
    </div>
  )
}

// Enterprise Pagination Controls
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number
  pageSize: number
  total: number
  onPageChange: (newPage: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const start = page * pageSize + 1
  const end = Math.min(total, (page + 1) * pageSize)

  return (
    <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-[12.5px] text-[#94A3B8]">
      <div>
        Showing <span className="font-semibold text-white">{total > 0 ? start : 0}</span> to{' '}
        <span className="font-semibold text-white">{end}</span> of{' '}
        <span className="font-semibold text-white">{total}</span> records
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          className="h-7 px-2"
        >
          <ChevronLeft className="size-3.5" /> Prev
        </Button>
        <span className="px-2 text-[12px] font-medium text-white/70">
          Page {page + 1} of {totalPages}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= totalPages - 1}
          onClick={() => onPageChange(page + 1)}
          className="h-7 px-2"
        >
          Next <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}
