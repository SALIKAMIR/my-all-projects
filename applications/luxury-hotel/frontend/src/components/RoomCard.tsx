import { BedDouble, Maximize2, Users } from 'lucide-react'
import { Link } from 'react-router'

import type { Room } from '@shared/content'
import { useCurrency } from '../lib/currency'
import { cx } from '../lib/cx'
import { useRates } from '../lib/rates'
import { Photo } from './Photo'

/** A room in a grid: photo, name, three facts and the nightly price. */
export function RoomCard({ room, className, ratio = '4/5', to }: { room: Room; className?: string; ratio?: string; to?: string }) {
  const { format } = useCurrency()
  const { priceFor } = useRates()
  return (
    <article className={cx('group relative flex flex-col', className)}>
      <Photo image={room.images[0]} ratio={ratio} zoom className="rounded-[var(--radius-xs)]" />
      <div className="mt-5 flex items-start justify-between gap-6">
        <h3 className="font-display text-[26px] leading-tight">
          <Link to={to ?? `/rooms/${room.slug}`} className="rounded-[var(--radius-xs)] after:absolute after:inset-0 focus-visible:outline-none after:focus-visible:outline-2 after:focus-visible:outline-offset-4 after:focus-visible:outline-glacier-deep">
            {room.name}
          </Link>
        </h3>
        <p className="shrink-0 pt-1.5 text-right text-[15px] text-muted">
          from <span className="text-ink">{format(priceFor(room.slug, room.price))}</span>
        </p>
      </div>
      <p className="mt-2 text-[15px] text-muted">{room.short}</p>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <li className="inline-flex items-center gap-1.5">
          <Maximize2 className="size-3.5" strokeWidth={1.5} aria-hidden /> {room.size} m²
        </li>
        <li className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" strokeWidth={1.5} aria-hidden /> Up to {room.maxGuests}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <BedDouble className="size-3.5" strokeWidth={1.5} aria-hidden /> {room.bed}
        </li>
      </ul>
    </article>
  )
}
