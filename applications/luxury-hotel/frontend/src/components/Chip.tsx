import type { ButtonHTMLAttributes } from 'react'

import { cx } from '../lib/cx'

/** A filter toggle. Pressed chips are solid ink. */
export function Chip({ pressed, className, force, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { pressed: boolean; force?: 'hover' | 'focus' }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-force={force}
      className={cx(
        'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[14px] transition-colors duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-40',
        pressed ? 'border-ink bg-ink text-white' : 'border-line-strong text-ink hover:border-ink data-[force=hover]:border-ink',
        className,
      )}
      {...rest}
    />
  )
}
