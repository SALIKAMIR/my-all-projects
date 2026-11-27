import { Check } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'

import { cx } from '../lib/cx'

/** A list of choices with arrow-key navigation; Enter or click picks one. */
export function Listbox<T extends string>({ options, value, onChange, label, autoFocus = false }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; autoFocus?: boolean }) {
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const current = Math.max(0, options.findIndex((o) => o.value === value))
  useEffect(() => {
    if (autoFocus) refs.current[current]?.focus()
  }, [current, autoFocus])
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (d) {
      e.preventDefault()
      refs.current[(i + d + options.length) % options.length]?.focus()
    }
    if (e.key === 'Home') refs.current[0]?.focus()
    if (e.key === 'End') refs.current[options.length - 1]?.focus()
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onChange(options[i].value)
    }
  }
  return (
    <ul role="listbox" aria-label={label} className="py-2">
      {options.map((o, i) => {
        const selected = o.value === value
        return (
          <li
            key={o.value}
            ref={(el) => {
              refs.current[i] = el
            }}
            role="option"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cx(
              'flex min-h-11 items-center justify-between gap-6 px-5 text-[15px] transition-colors hover:bg-frost focus-visible:bg-frost focus-visible:outline-none',
              selected ? 'text-ink' : 'text-muted',
            )}
          >
            {o.label}
            {selected && <Check className="size-4 text-glacier-deep" strokeWidth={1.75} aria-hidden />}
          </li>
        )
      })}
    </ul>
  )
}
