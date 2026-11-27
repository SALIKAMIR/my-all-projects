import type { ReactNode } from 'react'

import { cx } from '../lib/cx'

export function Stat({ value, label, tone = 'ink', className }: { value: ReactNode; label: string; tone?: 'ink' | 'light'; className?: string }) {
  return (
    <div className={cx('border-t pt-5', tone === 'light' ? 'border-white/20' : 'border-line', className)}>
      <p className="font-display text-[44px] leading-none font-normal md:text-[56px]">{value}</p>
      <p className={cx('mt-3 text-[15px]', tone === 'light' ? 'text-white/75' : 'text-muted')}>{label}</p>
    </div>
  )
}
