import { SearchX } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { EmptyState } from '../components/EmptyState'
import { Field, Select } from '../components/Field'
import { PageHero } from '../components/PageHero'
import { Reveal } from '../components/Reveal'
import { RoomCard } from '../components/RoomCard'
import { Section } from '../components/Section'
import { Tilt } from '../components/Tilt'
import { ROOM_TYPES, ROOMS } from '@shared/content'
import { useRates } from '../lib/rates'
import { useDocumentTitle } from '../lib/useDocumentTitle'

const SORTS = [
  { value: 'price-asc', label: 'Price, lowest first' },
  { value: 'price-desc', label: 'Price, highest first' },
  { value: 'size', label: 'Largest first' },
]

export function Rooms() {
  useDocumentTitle('Rooms & suites')
  const { priceFor } = useRates()
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? 'any'
  const guests = Number(params.get('guests') ?? 1)
  const sort = params.get('sort') ?? 'price-asc'
  const set = (k: string, v: string | null) =>
    setParams(
      () => {
        // Read the live URL: two quick changes in a row must not drop the first.
        const next = new URLSearchParams(window.location.search)
        if (v === null) next.delete(k)
        else next.set(k, v)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const price = (r: (typeof ROOMS)[number]) => priceFor(r.slug, r.price)
  const rooms = ROOMS.filter((r) => (type === 'any' || r.type === type) && r.maxGuests >= guests).sort((a, b) =>
    sort === 'price-desc' ? price(b) - price(a) : sort === 'size' ? b.size - a.size : price(a) - price(b),
  )

  return (
    <>
      <PageHero image="panorama" eyebrow="Rooms & suites" title={['Rooms with', 'the range inside']} intro="Forty-two keys across five kinds of room, every one with the mountains in the window." position="50% 60%" />
      <Section labelledBy="rooms-list">
        <h2 id="rooms-list" className="sr-only">
          Rooms
        </h2>
        <div className="flex flex-col gap-6 border-b border-line pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div role="group" aria-label="Room type" className="flex flex-wrap gap-2">
            {ROOM_TYPES.map((t) => (
              <Chip key={t.value} pressed={type === t.value} onClick={() => set('type', t.value === 'any' ? null : t.value)}>
                {t.value === 'any' ? 'All' : t.label}
              </Chip>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-6 sm:w-[440px]">
            <Field label="Guests">
              <Select value={String(guests)} onChange={(e) => set('guests', e.target.value === '1' ? null : e.target.value)}>
                <option value="1">Any</option>
                {[2, 3, 4, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}+ guests
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sort by">
              <Select value={sort} onChange={(e) => set('sort', e.target.value === 'price-asc' ? null : e.target.value)}>
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
        <p className="mt-6 text-sm text-muted" aria-live="polite">
          {rooms.length} {rooms.length === 1 ? 'room type' : 'room types'}
        </p>
        {rooms.length ? (
          <div className="mt-8 grid gap-x-8 gap-y-16 md:grid-cols-2">
            {rooms.map((room, i) => (
              <Reveal key={room.slug} delay={(i % 2) * 0.08}>
                <Tilt max={4} glare={false}>
                  <RoomCard room={room} ratio="3/2" />
                </Tilt>
              </Reveal>
            ))}
          </div>
        ) : (
          <EmptyState className="mt-8" icon={<SearchX className="size-6" strokeWidth={1.5} />} title="Nothing quite fits" action={<Button variant="outline" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>}>
            No room of that type sleeps {guests}. Try another type, or ask us about connecting rooms.
          </EmptyState>
        )}
      </Section>
    </>
  )
}
