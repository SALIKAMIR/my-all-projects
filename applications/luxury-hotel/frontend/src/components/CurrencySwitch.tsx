import { cx } from '../lib/cx'
import { useCurrency, type Currency } from '../lib/currency'

/** CHF / EUR toggle, styled like a language switch: the active one is bright. */
export function CurrencySwitch({ tone = 'light', className }: { tone?: 'light' | 'ink'; className?: string }) {
  const { currency, setCurrency } = useCurrency()
  const item = (c: Currency) => (
    <button
      type="button"
      aria-pressed={currency === c}
      onClick={() => setCurrency(c)}
      className={cx(
        'eyebrow inline-flex min-h-10 items-center rounded-[var(--radius-xs)] px-0.5 !text-[14px] transition-colors duration-[var(--duration-fast)]',
        tone === 'light'
          ? currency === c
            ? 'text-white'
            : 'text-white/70 hover:text-white'
          : currency === c
            ? 'text-ink'
            : 'text-muted hover:text-ink',
      )}
    >
      {c}
    </button>
  )
  return (
    <div role="group" aria-label="Show prices in" className={cx('inline-flex items-center gap-1.5', tone === 'light' && 'on-dark', className)}>
      {item('CHF')}
      <span aria-hidden className={tone === 'light' ? 'text-white/60' : 'text-faint'}>
        /
      </span>
      {item('EUR')}
    </div>
  )
}
