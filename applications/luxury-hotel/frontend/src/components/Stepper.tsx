import { Minus, Plus } from 'lucide-react'

import { cx } from '../lib/cx'

/** A − n + counter for guests and party size. */
export function Stepper({ label, hint, value, min = 0, max = 10, onChange, className }: { label: string; hint?: string; value: number; min?: number; max?: number; onChange: (n: number) => void; className?: string }) {
  const btn =
    'inline-flex size-10 items-center justify-center rounded-full border border-line-strong text-ink transition-colors hover:border-ink disabled:pointer-events-none disabled:opacity-35'
  return (
    <div className={cx('flex items-center justify-between gap-6', className)}>
      <div>
        <p className="text-[15px] text-ink">{label}</p>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      <div className="flex items-center gap-3" role="group" aria-label={label}>
        <button type="button" className={btn} aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>
          <Minus className="size-4" strokeWidth={1.5} />
        </button>
        <output aria-live="polite" className="w-6 text-center text-[15px] tabular-nums">
          {value}
        </output>
        <button type="button" className={btn} aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus className="size-4" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}
