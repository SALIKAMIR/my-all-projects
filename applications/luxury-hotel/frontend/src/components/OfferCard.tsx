import { Check } from 'lucide-react'

import type { Offer } from '@shared/content'
import { cx } from '../lib/cx'
import { ArrowLink } from './Button'
import { Photo } from './Photo'
import { Badge } from './Badge'

export function OfferCard({ offer, className, layout = 'stack' }: { offer: Offer; className?: string; layout?: 'stack' | 'row' }) {
  return (
    <article className={cx('group grid gap-6', layout === 'row' && 'md:grid-cols-[1.1fr_1fr] md:items-center md:gap-12', className)}>
      <div className="relative">
        <Photo image={offer.image} ratio={layout === 'row' ? '3/2' : '4/3'} zoom className="rounded-[var(--radius-xs)]" />
        <Badge tone="glass" className="absolute top-4 left-4">
          {offer.season}
        </Badge>
      </div>
      <div>
        <h3 className="font-display text-[30px] leading-tight">{offer.name}</h3>
        <p className="mt-2 text-[16px] text-muted">{offer.summary}</p>
        <ul className="mt-5 flex flex-col gap-2 text-[15px]">
          {offer.perks.map((p) => (
            <li key={p} className="flex items-start gap-2.5">
              <Check className="mt-1 size-3.5 shrink-0 text-glacier-deep" strokeWidth={2} aria-hidden />
              {p}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <ArrowLink to={`/booking?offer=${offer.code}`} aria-label={`Book ${offer.name}`}>
            Book this offer
          </ArrowLink>
          <span className="text-sm text-muted">
            From {offer.minNights} nights · code <span className="font-medium text-ink">{offer.code}</span>
          </span>
        </div>
      </div>
    </article>
  )
}
