import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { BOOKING_BAR, ROOM_TYPES } from '@shared/content'
import { cx } from '../lib/cx'
import { DEFAULT_SEARCH, guestsLabel, searchToParams, type Search } from '../lib/search'
import { useMediaQuery } from '../lib/useMediaQuery'
import { formatRange, formatShort, nightsBetween } from '@shared/dates'
import { ArrowButton, Button } from './Button'
import { Calendar } from './Calendar'
import { Listbox } from './Listbox'
import { Popover } from './Popover'
import { Stepper } from './Stepper'

/** One labelled field of the bar: a caps label over a value with a chevron and a hairline. */
function BarField({ label, value, placeholder, open, toggle, id, triggerRef, error, force }: { label: string; value: string | null; placeholder: string; open: boolean; toggle: () => void; id: string; triggerRef: React.RefObject<HTMLButtonElement | null>; error?: boolean; force?: 'hover' | 'focus' }) {
  const labelId = useId()
  return (
    <div className="flex flex-col gap-[18px]">
      <span id={labelId} className="eyebrow !text-[12px] !tracking-[0.07em] text-white/70">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-labelledby={labelId}
        aria-describedby={`${labelId}-v`}
        aria-invalid={error || undefined}
        data-force={force}
        onClick={toggle}
        className={cx(
          'group flex min-h-10 w-full items-center justify-between gap-3 border-b pb-[13px] lg:min-h-0 text-left text-[15px] leading-none font-light transition-colors duration-[var(--duration-fast)]',
          error ? 'border-[#ffb4a6]' : 'border-white/25 hover:border-white/60 data-[force=hover]:border-white/60',
          open && 'border-white/80',
        )}
      >
        <span id={`${labelId}-v`} className={cx('truncate', value ? 'text-white' : 'text-white/85')}>
          {value ?? placeholder}
        </span>
        <ChevronDown className={cx('size-4 shrink-0 text-white/85 transition-transform duration-[var(--duration-base)]', open && 'rotate-180')} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  )
}

/**
 * The smoked-glass booking bar over the hero: dates, room type and guests,
 * then on to /booking with the search in the URL.
 */
export function BookingBar({ initial = DEFAULT_SEARCH, className, children }: { initial?: Search; className?: string; children?: ReactNode }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState<Search>(initial)
  const [openField, setOpenField] = useState<'date' | 'type' | 'guests' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const wide = useMediaQuery('(min-width: 768px)')
  const errorId = useId()

  const set = (patch: Partial<Search>) => {
    setError(null)
    setSearch((s) => ({ ...s, ...patch }))
  }
  const openOnly = (field: typeof openField) => (o: boolean) => setOpenField(o ? field : null)

  const dateValue = search.checkIn && search.checkOut ? `${formatRange(search.checkIn, search.checkOut)} · ${nightsBetween(search.checkIn, search.checkOut)} nights` : search.checkIn ? `${formatShort(search.checkIn)} – …` : null
  const typeValue = search.type === 'any' ? null : ROOM_TYPES.find((t) => t.value === search.type)?.label ?? null

  const submit = () => {
    if (!search.checkIn || !search.checkOut) {
      setError('Choose your arrival and departure dates.')
      setOpenField('date')
      return
    }
    navigate(`/booking?${searchToParams(search)}`)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      aria-label="Check availability"
      aria-describedby={error ? errorId : undefined}
      className={cx('on-dark glass relative grid gap-4 px-5 py-5 text-white md:grid-cols-2 md:gap-x-10 md:px-10 md:py-7 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end lg:gap-8 lg:px-12 xl:gap-[54px] xl:px-[99px] xl:pt-[27px] xl:pb-[22px]', className)}
    >
      <Popover
        label="Choose dates"
        placement="top"
        sheet
        open={openField === 'date'}
        onOpenChange={openOnly('date')}
        panelClassName="w-[min(92vw,680px)] p-6"
        trigger={({ open, toggle, id, ref }) => (
          <BarField label={BOOKING_BAR.date} value={dateValue} placeholder={BOOKING_BAR.datePlaceholder} open={open} toggle={toggle} id={id} triggerRef={ref} error={!!error} />
        )}
      >
        {(close) => (
          <div>
            <Calendar
              mode="range"
              months={wide ? 2 : 1}
              value={{ from: search.checkIn, to: search.checkOut }}
              onChange={(r) => set({ checkIn: r.from, checkOut: r.to })}
            />
            <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
              <p className="text-sm text-muted" aria-live="polite">
                {search.checkIn && search.checkOut
                  ? `${formatShort(search.checkIn)} – ${formatShort(search.checkOut)} · ${nightsBetween(search.checkIn, search.checkOut)} nights`
                  : search.checkIn
                    ? 'Now choose your departure'
                    : 'Choose your arrival'}
              </p>
              <Button size="sm" onClick={close} disabled={!search.checkOut}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Popover>

      <Popover
        label="Room type"
        placement="top"
        sheet
        align="stretch"
        open={openField === 'type'}
        onOpenChange={openOnly('type')}
        panelClassName="min-w-[240px]"
        trigger={({ open, toggle, id, ref }) => (
          <BarField label={BOOKING_BAR.type} value={typeValue} placeholder="Suite or room" open={open} toggle={toggle} id={id} triggerRef={ref} />
        )}
      >
        {(close) => (
          <Listbox
            label="Room type"
            autoFocus
            options={ROOM_TYPES}
            value={search.type}
            onChange={(v) => {
              set({ type: v })
              close()
            }}
          />
        )}
      </Popover>

      <Popover
        label="Guests"
        placement="top"
        sheet
        align={wide ? 'start' : 'stretch'}
        open={openField === 'guests'}
        onOpenChange={openOnly('guests')}
        panelClassName="w-full min-w-[300px] p-6"
        trigger={({ open, toggle, id, ref }) => (
          <BarField
            label={BOOKING_BAR.guests}
            value={search.adults !== DEFAULT_SEARCH.adults || search.children ? guestsLabel(search.adults, search.children) : null}
            placeholder={BOOKING_BAR.guestsPlaceholder}
            open={open}
            toggle={toggle}
            id={id}
            triggerRef={ref}
          />
        )}
      >
        {(close) => (
          <div className="flex flex-col gap-5">
            <Stepper label="Adults" value={search.adults} min={1} max={6} onChange={(n) => set({ adults: n })} />
            <Stepper label="Children" hint="Up to 12 years" value={search.children} min={0} max={4} onChange={(n) => set({ children: n })} />
            <Button size="sm" onClick={close}>
              Done
            </Button>
          </div>
        )}
      </Popover>

      <div className="flex items-end lg:pb-[4px]">
        <ArrowButton type="submit" tone="light" className="!text-[15px] !tracking-[0.06em] lg:-mb-px">
          {BOOKING_BAR.submit}
        </ArrowButton>
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-sm text-[#ffd2c8] lg:absolute lg:right-12 lg:bottom-[calc(100%+12px)] lg:rounded-[var(--radius-xs)] lg:bg-scrim/80 lg:px-3 lg:py-1.5 xl:right-[99px]">
          {error}
        </p>
      )}
      {children}
    </form>
  )
}
