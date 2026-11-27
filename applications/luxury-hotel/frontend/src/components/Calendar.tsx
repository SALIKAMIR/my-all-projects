import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import { cx } from '../lib/cx'
import { addDays, parseISO, todayISO, toISO } from '@shared/dates'
import { IconButton } from './Button'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

export type Range = { from: string | null; to: string | null }

type Props = {
  /** Number of months side by side. */
  months?: 1 | 2
  min?: string
  isDisabled?: (iso: string) => boolean
  className?: string
} & ({ mode: 'range'; value: Range; onChange: (r: Range) => void } | { mode: 'single'; value: string | null; onChange: (iso: string) => void })

function monthStart(iso: string) {
  return `${iso.slice(0, 7)}-01`
}
function shiftMonth(first: string, n: number) {
  const d = parseISO(first)!
  d.setUTCMonth(d.getUTCMonth() + n)
  return toISO(d)
}
function monthGrid(first: string) {
  const d = parseISO(first)!
  const lead = (d.getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  const cells: (string | null)[] = Array.from({ length: lead }, () => null)
  for (let i = 0; i < days; i++) cells.push(addDays(first, i))
  return cells
}
function label(iso: string) {
  const d = parseISO(iso)!
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** Month grid date picker: range or single, arrow keys move, Enter picks. */
export function Calendar(props: Props) {
  const { months = 2, className } = props
  const min = props.min ?? todayISO()
  const selectedStart = props.mode === 'range' ? props.value.from : props.value
  const selectedEnd = props.mode === 'range' ? props.value.to : props.value
  const [view, setView] = useState(() => monthStart(selectedStart ?? min))
  const [focus, setFocus] = useState(() => selectedStart ?? min)
  const [hover, setHover] = useState<string | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    if (!moved.current) return
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus()
  }, [focus, view])

  const disabled = (iso: string) => iso < min || (props.isDisabled?.(iso) ?? false)

  const pick = (iso: string) => {
    if (disabled(iso)) return
    if (props.mode === 'single') return props.onChange(iso)
    const { from, to } = props.value
    if (!from || (from && to) || iso <= from) props.onChange({ from: iso, to: null })
    else props.onChange({ from, to: iso })
  }

  const onKey = (e: KeyboardEvent, iso: string) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key in step) {
      e.preventDefault()
      const next = addDays(iso, step[e.key])
      if (next < min) return
      moved.current = true
      setFocus(next)
      const last = shiftMonth(view, months - 1)
      if (next < view) setView(monthStart(next))
      else if (monthStart(next) > last) setView(shiftMonth(monthStart(next), -(months - 1)))
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(iso)
    }
  }

  const rangeEnd = props.mode === 'range' && props.value.from && !props.value.to ? hover : selectedEnd
  const canPrev = view > monthStart(min)

  return (
    <div className={cx('select-none', className)} ref={grid}>
      <div className="mb-3 flex items-center justify-between">
        <IconButton size="sm" aria-label="Previous month" disabled={!canPrev} onClick={() => setView(shiftMonth(view, -1))}>
          <ChevronLeft className="size-4" strokeWidth={1.5} />
        </IconButton>
        <p className="sr-only" aria-live="polite">
          {MONTHS[parseISO(view)!.getUTCMonth()]} {parseISO(view)!.getUTCFullYear()}
        </p>
        <IconButton size="sm" aria-label="Next month" onClick={() => setView(shiftMonth(view, 1))}>
          <ChevronRight className="size-4" strokeWidth={1.5} />
        </IconButton>
      </div>
      <div className={cx('grid gap-8', months === 2 && 'sm:grid-cols-2')}>
        {Array.from({ length: months }, (_, m) => {
          const first = shiftMonth(view, m)
          const d = parseISO(first)!
          return (
            <div key={first} className={cx(m === 1 && 'hidden sm:block')}>
              <p className="-mt-12 mb-5 text-center font-display text-lg">
                {MONTHS[d.getUTCMonth()]} {d.getUTCFullYear()}
              </p>
              <div role="group" aria-label={`${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`} className="grid grid-cols-7 gap-y-1">
                {WEEK.map((w) => (
                  <span key={w} aria-hidden className="caps pb-2 text-center !text-[10px] text-muted">
                    {w}
                  </span>
                ))}
                {monthGrid(first).map((iso, i) => {
                  if (!iso) return <span key={`blank-${i}`} />
                  const off = disabled(iso)
                  const isStart = iso === selectedStart
                  const isEnd = iso === selectedEnd
                  const inRange = !!(selectedStart && rangeEnd && iso > selectedStart && iso < rangeEnd)
                  const edge = isStart || isEnd
                  return (
                    <button
                      key={iso}
                      type="button"
                      data-day={iso}
                      tabIndex={iso === focus ? 0 : -1}
                      aria-label={`${label(iso)}${off ? ', unavailable' : ''}`}
                      aria-pressed={edge}
                      aria-disabled={off || undefined}
                      onClick={() => pick(iso)}
                      onMouseEnter={() => setHover(iso)}
                      onFocus={() => setFocus(iso)}
                      onKeyDown={(e) => onKey(e, iso)}
                      className={cx(
                        'relative mx-auto flex size-10 items-center justify-center text-sm tabular-nums transition-colors duration-[var(--duration-fast)] focus-visible:z-10',
                        inRange && 'w-full bg-glacier-soft',
                        edge ? 'rounded-full bg-ink text-white' : !off && 'rounded-full hover:bg-frost',
                        off && 'cursor-not-allowed text-faint line-through decoration-faint/60',
                        iso === todayISO() && !edge && 'font-medium underline decoration-glacier underline-offset-4',
                      )}
                    >
                      {parseISO(iso)!.getUTCDate()}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
