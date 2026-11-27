import { cx } from '../lib/cx'

export function Quote({ quote, name, place, stay, size = 'lg', className }: { quote: string; name: string; place: string; stay: string; size?: 'lg' | 'md'; className?: string }) {
  return (
    <figure className={className}>
      <blockquote className={cx('font-display-italic !font-normal text-balance', size === 'lg' ? 'text-[30px] leading-[1.25] md:text-[44px]' : 'text-[24px] leading-snug')}>
        “{quote}”
      </blockquote>
      <figcaption className="mt-7 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="caps">{name}</span>
        <span className="text-[15px] opacity-75">
          {place} · {stay}
        </span>
      </figcaption>
    </figure>
  )
}
