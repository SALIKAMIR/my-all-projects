import { useId } from 'react'

import { cx } from '../lib/cx'

/** A row of time slots as a radio group. */
export function TimeChips({ label = 'Time', times, value, onChange, error, disabled }: { label?: string; times: string[]; value: string | null; onChange: (t: string) => void; error?: string; disabled?: (t: string) => boolean }) {
  const id = useId()
  return (
    <fieldset aria-describedby={error ? `${id}-e` : undefined}>
      <legend className="caps mb-3 text-muted">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {times.map((t) => {
          const off = disabled?.(t) ?? false
          return (
            <label key={t} className={cx('relative', off && 'pointer-events-none opacity-40')}>
              <input type="radio" name={id} value={t} checked={value === t} disabled={off} onChange={() => onChange(t)} className="peer sr-only" />
              <span className="inline-flex h-10 min-w-[72px] cursor-pointer items-center justify-center rounded-full border border-line-strong px-4 text-[14px] tabular-nums transition-colors peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-glacier-deep hover:border-ink">
                {t}
              </span>
            </label>
          )
        })}
      </div>
      {error && (
        <p id={`${id}-e`} className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  )
}
