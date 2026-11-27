import { CalendarDays, ChevronDown } from 'lucide-react'
import { useId } from 'react'

import { cx } from '../lib/cx'
import { useMediaQuery } from '../lib/useMediaQuery'
import { formatShort, nightsBetween } from '@shared/dates'
import { Button } from './Button'
import { Calendar, type Range } from './Calendar'
import { Popover } from './Popover'

const trigger =
  'flex w-full items-center justify-between gap-3 border-b border-line-strong py-2.5 text-left text-[15px] transition-colors hover:border-ink/60 aria-expanded:border-ink aria-[invalid=true]:border-danger'

/** A labelled date-range field on light surfaces: opens a two-month calendar. */
export function DateRangeField({ label = 'Dates', value, onChange, error, isDisabled, className }: { label?: string; value: Range; onChange: (r: Range) => void; error?: string; isDisabled?: (iso: string) => boolean; className?: string }) {
  const id = useId()
  const wide = useMediaQuery('(min-width: 768px)')
  const text = value.from && value.to ? `${formatShort(value.from)} – ${formatShort(value.to)} · ${nightsBetween(value.from, value.to)} nights` : value.from ? `${formatShort(value.from)} – choose departure` : null
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <span id={`${id}-l`} className="caps text-muted">
        {label}
      </span>
      <Popover
        label="Choose dates"
        sheet
        panelClassName="w-[min(88vw,660px)] p-6"
        trigger={({ open, toggle, id: pid, ref }) => (
          <button ref={ref} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? pid : undefined} aria-labelledby={`${id}-l ${id}-v`} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-e` : undefined} onClick={toggle} className={trigger}>
            <span id={`${id}-v`} className={cx('inline-flex items-center gap-2.5', text ? 'text-ink' : 'text-muted')}>
              <CalendarDays className="size-4 text-muted" strokeWidth={1.5} aria-hidden />
              {text ?? 'Add dates'}
            </span>
            <ChevronDown className="size-4 text-muted" strokeWidth={1.5} aria-hidden />
          </button>
        )}
      >
        {(close) => (
          <>
            <Calendar mode="range" months={wide ? 2 : 1} value={value} onChange={onChange} isDisabled={isDisabled} />
            <div className="mt-5 flex justify-end border-t border-line pt-4">
              <Button size="sm" onClick={close} disabled={!value.to}>
                Done
              </Button>
            </div>
          </>
        )}
      </Popover>
      {error && (
        <p id={`${id}-e`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** A single date on light surfaces. Days `isDisabled` returns true for are struck out. */
export function DateField({ label = 'Date', value, onChange, error, isDisabled, className }: { label?: string; value: string | null; onChange: (iso: string) => void; error?: string; isDisabled?: (iso: string) => boolean; className?: string }) {
  const id = useId()
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <span id={`${id}-l`} className="caps text-muted">
        {label}
      </span>
      <Popover
        label="Choose a date"
        panelClassName="w-[min(88vw,340px)] p-5"
        trigger={({ open, toggle, id: pid, ref }) => (
          <button ref={ref} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? pid : undefined} aria-labelledby={`${id}-l ${id}-v`} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-e` : undefined} onClick={toggle} className={trigger}>
            <span id={`${id}-v`} className={cx('inline-flex items-center gap-2.5', value ? 'text-ink' : 'text-muted')}>
              <CalendarDays className="size-4 text-muted" strokeWidth={1.5} aria-hidden />
              {value ? formatShort(value) : 'Choose a date'}
            </span>
            <ChevronDown className="size-4 text-muted" strokeWidth={1.5} aria-hidden />
          </button>
        )}
      >
        {(close) => (
          <Calendar
            mode="single"
            months={1}
            value={value}
            isDisabled={isDisabled}
            onChange={(iso) => {
              onChange(iso)
              close()
            }}
          />
        )}
      </Popover>
      {error && (
        <p id={`${id}-e`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
