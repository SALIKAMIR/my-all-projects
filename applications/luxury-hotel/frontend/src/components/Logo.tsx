import { Link } from 'react-router'

import { SITE } from '@shared/content'
import { cx } from '../lib/cx'

/** The wordmark: the house name in the italic display serif. */
export function Logo({ className, full = false, asLink = true }: { className?: string; full?: boolean; asLink?: boolean }) {
  const mark = (
    <span className={cx('font-display-italic text-[25px] leading-none !font-medium tracking-[-0.01em]', className)}>
      {full ? SITE.name : SITE.wordmark}
      {!full && <span className="sr-only"> Heights, home</span>}
    </span>
  )
  if (!asLink) return mark
  return (
    <Link to="/" className="inline-flex min-h-10 items-center rounded-[var(--radius-xs)] px-1" aria-label={full ? `${SITE.name}, home` : undefined}>
      {mark}
    </Link>
  )
}
