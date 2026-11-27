import { AlertCircle, Check, Expand } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { DateRangeField } from '../components/DateField'
import { Lightbox } from '../components/Lightbox'
import { PageHero } from '../components/PageHero'
import { Photo } from '../components/Photo'
import { RoomCard } from '../components/RoomCard'
import { Container, Section, SectionHeading } from '../components/Section'
import { Stepper } from '../components/Stepper'
import { IMAGES, ROOMS, SITE } from '@shared/content'
import { useCurrency } from '../lib/currency'
import { useRates } from '../lib/rates'
import { searchToParams } from '../lib/search'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { formatShort } from '@shared/dates'
import { quoteStay, soldOutNights } from '@shared/pricing'
import { NotFound } from './NotFound'

export function RoomDetail() {
  const { slug } = useParams()
  const room = ROOMS.find((r) => r.slug === slug)
  useDocumentTitle(room?.name ?? 'Room not found')
  const [photo, setPhoto] = useState<number | null>(null)
  if (!room) return <NotFound />
  const others = ROOMS.filter((r) => r.slug !== room.slug).slice(0, 3)

  return (
    <>
      <PageHero image={room.images[0]} eyebrow={`${room.size} m² · ${room.view}`} title={[room.name]} intro={room.short} />
      <Section>
        <div className="grid gap-14 lg:grid-cols-[1fr_400px] lg:gap-20">
          <div>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr]" aria-label="Photos">
              {room.images.map((key, i) => (
                <li key={key} className={i === 0 ? 'col-span-2 md:col-span-1 md:row-span-2' : ''}>
                  <button type="button" onClick={() => setPhoto(i)} className="group relative block h-full w-full overflow-hidden rounded-[var(--radius-xs)]" aria-label={`View photo ${i + 1}: ${IMAGES[key].alt}`}>
                    <Photo image={key} ratio={i === 0 ? '3/2' : '4/3'} zoom alt="" className={i === 0 ? 'md:!aspect-auto md:h-full md:min-h-[360px]' : ''} />
                    {i === 0 && (
                      <span className="on-dark glass absolute right-3 bottom-3 inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] text-white">
                        <Expand className="size-3.5" strokeWidth={1.5} aria-hidden /> {room.images.length} photos
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-14 grid gap-5 text-[17px] leading-relaxed text-muted">
              {room.description.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>

            <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">
              {[
                ['Size', `${room.size} m²`],
                ['Sleeps', `Up to ${room.maxGuests}`],
                ['Beds', room.bed],
                ['View', room.view],
              ].map(([k, v]) => (
                <div key={k} className="border-t border-line pt-4">
                  <dt className="caps text-muted">{k}</dt>
                  <dd className="mt-2 font-display text-[21px] leading-snug">{v}</dd>
                </div>
              ))}
            </dl>

            <h2 className="mt-16 font-display text-[30px]">In the room</h2>
            <ul className="mt-6 grid gap-x-8 gap-y-3 text-[16px] sm:grid-cols-2">
              {room.amenities.map((a) => (
                <li key={a} className="flex items-start gap-3 border-b border-line pb-3">
                  <Check className="mt-1 size-4 shrink-0 text-glacier-deep" strokeWidth={1.75} aria-hidden />
                  {a}
                </li>
              ))}
            </ul>
            <p className="mt-8 text-[15px] text-muted">
              Check-in from {SITE.checkIn}, check-out by {SITE.checkOut}. Breakfast is included on every rate.
            </p>
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            <AvailabilityCard slug={room.slug} />
          </aside>
        </div>
      </Section>

      <Section tone="surface" labelledBy="other-rooms">
        <SectionHeading id="other-rooms" eyebrow="Also at Aurelle" title="Other ways to stay" />
        <Container className="!px-0">
          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {others.map((r) => (
              <RoomCard key={r.slug} room={r} ratio="4/3" />
            ))}
          </div>
        </Container>
      </Section>

      <Lightbox photos={[...room.images]} index={photo} onClose={() => setPhoto(null)} onIndex={setPhoto} title={room.name} />
    </>
  )
}

function AvailabilityCard({ slug }: { slug: string }) {
  const room = ROOMS.find((r) => r.slug === slug)!
  const navigate = useNavigate()
  const { format } = useCurrency()
  const { priceFor } = useRates()
  const [range, setRange] = useState<{ from: string | null; to: string | null }>({ from: null, to: null })
  const [adults, setAdults] = useState(Math.min(2, room.maxGuests))
  const [children, setChildren] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [serverQuote, setServerQuote] = useState<{ total: number; nights: number; rateName: string } | null>(null)
  const blocked = range.from && range.to ? soldOutNights(slug, range.from, range.to) : []
  const quote = range.from && range.to ? quoteStay({ room: slug, checkIn: range.from, checkOut: range.to, adults, rate: 'flexible' }) : null

  // The server owns the price. Ask it whenever the dates or party change so a
  // rate edited in the management system shows here immediately.
  useEffect(() => {
    if (!range.from || !range.to) {
      setServerQuote(null)
      return
    }
    const ctrl = new AbortController()
    const params = new URLSearchParams({ room: slug, checkIn: range.from, checkOut: range.to, adults: String(adults), children: String(children), rate: 'flexible' })
    fetch(`/api/quote?${params}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => setServerQuote((d as { quote?: { total: number; nights: number; rateName: string } }).quote ?? null))
      .catch(() => {})
    return () => ctrl.abort()
  }, [slug, range.from, range.to, adults, children])

  return (
    <div className="border border-line bg-surface p-6 shadow-[var(--shadow-card)] md:p-8">
      <p className="caps text-muted">From</p>
      <p className="mt-1 font-display text-[38px] leading-none">
        {format(priceFor(room.slug, room.price))} <span className="font-sans text-[15px] font-light text-muted">/ night</span>
      </p>
      <div className="mt-8 grid gap-6">
        <DateRangeField
          value={range}
          onChange={(r) => {
            setError(null)
            setRange(r)
          }}
          error={error ?? undefined}
        />
        <Stepper label="Adults" value={adults} min={1} max={room.maxGuests - children} onChange={setAdults} />
        <Stepper label="Children" hint="Up to 12 years" value={children} min={0} max={Math.min(4, room.maxGuests - adults)} onChange={setChildren} />
      </div>
      {blocked.length > 0 && (
        <p role="alert" className="mt-6 flex items-start gap-2 text-[15px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          Fully booked on {blocked.map(formatShort).join(', ')}. Try other dates.
        </p>
      )}
      {quote && !blocked.length && (
        <div className="mt-6 flex items-baseline justify-between border-t border-line pt-5" aria-live="polite">
          <span className="text-[15px] text-muted">
            {serverQuote?.nights ?? quote.nights} nights, flexible rate
            <Badge tone="glacier" className="ml-2 align-middle">
              Breakfast
            </Badge>
          </span>
          <span className="font-display text-[24px]">{format(serverQuote?.total ?? quote.total)}</span>
        </div>
      )}
      <Button
        className="mt-7 w-full"
        size="lg"
        disabled={blocked.length > 0}
        onClick={() => {
          if (!range.from || !range.to) return setError('Choose your arrival and departure dates.')
          navigate(`/booking?${searchToParams({ checkIn: range.from, checkOut: range.to, adults, children, room: slug })}&step=2`)
        }}
      >
        Check availability
      </Button>
      <p className="mt-4 text-center text-sm text-muted">Free cancellation up to 7 days before arrival</p>
    </div>
  )
}
