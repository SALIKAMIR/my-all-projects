import type { ReactNode } from 'react'

import { cx } from '../lib/cx'

/** Page width and side padding, matching the frame's 63px gutter on desktop. */
export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('mx-auto w-full max-w-[1440px] px-5 md:px-10 lg:px-[63px]', className)}>{children}</div>
}

export function Section({ className, children, id, tone = 'snow', labelledBy }: { className?: string; children: ReactNode; id?: string; tone?: 'snow' | 'surface' | 'dusk'; labelledBy?: string }) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cx('py-20 md:py-28', tone === 'surface' && 'bg-surface', tone === 'dusk' && 'on-dark bg-dusk text-white', className)}
    >
      <Container>{children}</Container>
    </section>
  )
}

/** Eyebrow, serif title and an optional intro; `align` centres it. */
export function SectionHeading({
  eyebrow,
  title,
  intro,
  id,
  align = 'left',
  tone = 'ink',
  action,
  className,
  as: Tag = 'h2',
}: {
  eyebrow?: string
  title: ReactNode
  intro?: ReactNode
  id?: string
  align?: 'left' | 'center'
  tone?: 'ink' | 'light'
  action?: ReactNode
  className?: string
  as?: 'h1' | 'h2' | 'h3'
}) {
  return (
    <div className={cx('flex flex-col gap-6 md:flex-row md:items-end md:justify-between', align === 'center' && 'items-center text-center md:flex-col md:items-center', className)}>
      <div className={cx('max-w-3xl', align === 'center' && 'mx-auto')}>
        {eyebrow && <p className={cx('caps mb-5', tone === 'light' ? 'text-white/75' : 'text-glacier-deep')}>{eyebrow}</p>}
        <Tag id={id} className="font-display text-display font-normal text-balance">
          {title}
        </Tag>
        {intro && <div className={cx('mt-6 max-w-2xl text-[17px] leading-relaxed', tone === 'light' ? 'text-white/80' : 'text-muted', align === 'center' && 'mx-auto')}>{intro}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
