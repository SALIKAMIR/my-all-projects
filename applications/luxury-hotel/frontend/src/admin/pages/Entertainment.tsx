import { Music, Plus, Ticket, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { get, patch, post } from '../api'
import { BarChart, ChartCard } from '../charts'
import { Badge, Button, EmptyState, Input, Kpi, Panel, Segmented, Select } from '../ui'

type Event = {
  id: string
  title: string
  kind: string
  venue: string
  starts_at: string
  doors_at: string | null
  duration_minutes: number
  capacity: number
  tickets_sold: number
  price: number
  host: string | null
  status: string
  description: string | null
}

const chf = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(n) || 0)

/** Programme times are stored as wall-clock times for the hotel; keep them unshifted. */
const wallClock = (iso: string) => new Date(iso.replace(/Z$/, ''))

function parse(iso: string) {
  const date = wallClock(iso)
  if (Number.isNaN(date.getTime())) return { day: '—', date: '—', time: '—' }
  return {
    day: date.toLocaleDateString('en-GB', { weekday: 'short' }),
    date: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    time: date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  }
}

const localInput = () => {
  const d = new Date(Date.now() + 86_400_000)
  d.setMinutes(0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T20:00`
}

export function EntertainmentPage() {
  const [data, setData] = useState<any>(null)
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<'upcoming' | 'all'>('upcoming')
  const [form, setForm] = useState({ title: '', kind: 'Live music', venue: 'The Fireside Lounge', startsAt: localInput(), capacity: '60', price: '30', host: '' })

  const load = () =>
    get('/api/admin/entertainment')
      .then(setData)
      .catch((err: any) => setNotice(err.message))

  useEffect(() => {
    load()
  }, [])

  const events: Event[] = data?.events ?? []
  const now = Date.now()
  const upcoming = useMemo(
    () => events.filter((e) => wallClock(e.starts_at).getTime() > now - 6 * 3_600_000 && !['completed', 'cancelled'].includes(e.status)),
    [events, now],
  )
  const shown = view === 'upcoming' ? upcoming : events
  const next = upcoming[0] ?? null

  const sold = upcoming.reduce((s, e) => s + Number(e.tickets_sold), 0)
  const capacity = upcoming.reduce((s, e) => s + Number(e.capacity), 0)
  const fill = capacity ? Math.round((sold / capacity) * 100) : 0
  const onSale = upcoming.reduce((s, e) => s + Number(e.tickets_sold) * Number(e.price), 0)
  const liveNow = events.filter((e) => ['doors', 'live'].includes(e.status)).length

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn()
      setNotice(message)
      await load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const setStatus = (event: Event, status: string) => act(() => patch(`/api/admin/entertainment/events/${event.id}`, { status }), `${event.title} marked ${status.replace('_', ' ')}.`)
  const sell = (event: Event, quantity = 1) => act(() => post(`/api/admin/entertainment/events/${event.id}/sell`, { quantity }), `${quantity} ticket${quantity === 1 ? '' : 's'} sold for ${event.title}.`)

  const addShow = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.startsAt) return
    await act(
      () => post('/api/admin/entertainment/events', { ...form, capacity: Number(form.capacity), price: Number(form.price), durationMinutes: 90 }),
      `${form.title} added to the programme.`,
    )
    setForm({ ...form, title: '', host: '' })
  }

  const chart = shown.filter((e) => e.status !== 'cancelled').slice(0, 8).map((e) => ({ label: e.title.split('—')[0].trim().slice(0, 14), value: Number(e.tickets_sold) }))

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-[12px] text-white/55">
          <span className="grid size-9 place-items-center rounded-xl border border-citrus/25 bg-citrus/10 text-citrus"><Music className="size-4" /></span>
          Programme, doors and ticket sales
        </span>
        <Segmented
          label="event-view"
          value={view}
          onChange={setView}
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'all', label: 'All' },
          ]}
        />
        <Badge tone={liveNow ? 'live' : 'scheduled'} className="ml-auto">{liveNow ? `${liveNow} live now` : 'room dark'}</Badge>
      </div>

      {notice && <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Upcoming shows" value={upcoming.length} hint={`${events.filter((e) => e.status === 'sold_out').length} sold out`} tone="citrus" icon={<Music className="size-4" />} />
        <Kpi label="Tickets sold" value={sold} hint={`of ${capacity} seats on sale`} tone="coral" icon={<Ticket className="size-4" />} />
        <Kpi label="Room fill" value={`${fill}%`} hint="Across the upcoming programme" tone="azure" icon={<Users className="size-4" />} />
        <Kpi label="On-sale value" value={chf(onSale)} hint="Tickets sold × price" tone="gold" />
      </div>

      {next && (
        <div className="pms-card relative overflow-hidden p-5 md:p-6">
          <span className="pointer-events-none absolute -right-10 -top-16 size-64 rounded-full bg-coral/15 blur-3xl" />
          <span className="pointer-events-none absolute -bottom-20 left-1/3 size-56 rounded-full bg-glow-2/15 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.22em] text-coral">
                <span className="size-1.5 animate-pulse rounded-full bg-coral" /> Next in the room
              </p>
              <h2 className="mt-2 font-display text-[26px] leading-tight text-white md:text-[30px]">{next.title}</h2>
              <p className="mt-1.5 text-[12px] text-white/45">
                {parse(next.starts_at).day} {parse(next.starts_at).date} · {parse(next.starts_at).time} · {next.venue} · {next.kind}
              </p>
              {next.description && <p className="mt-3 max-w-xl text-[12.5px] leading-relaxed text-white/45">{next.description}</p>}
              <div className="mt-4 max-w-md">
                <div className="flex items-center justify-between text-[11px] text-white/45">
                  <span>{next.tickets_sold} of {next.capacity} tickets</span>
                  <span className="tabular-nums">{Math.round((Number(next.tickets_sold) / Math.max(1, Number(next.capacity))) * 100)}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (Number(next.tickets_sold) / Math.max(1, Number(next.capacity))) * 100)}%`, background: 'linear-gradient(90deg,#ff8f6b,#ffd166)', boxShadow: '0 0 14px rgb(255 143 107 / 0.55)' }} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={next.status}>{next.status}</Badge>
              {next.status === 'scheduled' && <Button size="sm" variant="secondary" onClick={() => setStatus(next, 'doors')}>Open doors</Button>}
              {['doors', 'scheduled'].includes(next.status) && <Button size="sm" onClick={() => setStatus(next, 'live')}>Go live</Button>}
              <Button size="sm" variant="secondary" icon={<Ticket className="size-3.5" />} onClick={() => sell(next)} disabled={next.tickets_sold >= next.capacity || ['completed', 'cancelled'].includes(next.status)}>Sell 1</Button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Programme" subtitle={view === 'upcoming' ? 'Doors, capacity and ticket actions' : 'Every event on the books'} bodyClassName="p-2 md:p-3">
          {shown.length ? (
            <ul className="grid gap-1.5">
              {shown.map((event) => {
                const when = parse(event.starts_at)
                const pct = Math.min(100, Math.round((Number(event.tickets_sold) / Math.max(1, Number(event.capacity))) * 100))
                return (
                  <li key={event.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3.5 py-3">
                    <div className="grid w-12 shrink-0 place-content-center rounded-lg border border-white/10 bg-white/[0.03] py-1 text-center">
                      <span className="text-[8.5px] uppercase tracking-[0.16em] text-white/35">{when.day}</span>
                      <span className="font-display text-[15px] leading-tight text-white">{when.date.split(' ')[0]}</span>
                      <span className="text-[8px] uppercase tracking-wider text-white/30">{when.date.split(' ')[1]}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] text-white/85">{event.title}</p>
                      <p className="truncate text-[10.5px] text-white/30">{when.time} · {event.venue} · {event.kind} · {event.host ?? 'House'}</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 100 ? 'linear-gradient(90deg,#ffd166,#ff8f6b)' : 'linear-gradient(90deg,#4fd1c5,#5aa9ff)' }} />
                        </div>
                        <span className="w-16 shrink-0 text-right text-[10px] tabular-nums text-white/40">{event.tickets_sold}/{event.capacity}</span>
                      </div>
                    </div>
                    <span className="w-14 text-right text-[11.5px] tabular-nums text-gold/80">{event.price ? chf(event.price) : 'Free'}</span>
                    <Badge tone={event.status}>{event.status}</Badge>
                    <div className="flex gap-1">
                      <Button size="sm" variant="secondary" onClick={() => sell(event)} disabled={event.tickets_sold >= event.capacity || ['completed', 'cancelled'].includes(event.status)}>+1</Button>
                      {['scheduled', 'doors'].includes(event.status) && <Button size="sm" variant="ghost" onClick={() => setStatus(event, 'completed')}>Done</Button>}
                      {!['completed', 'cancelled'].includes(event.status) && <Button size="sm" variant="ghost" className="text-negative/60 hover:text-negative" onClick={() => setStatus(event, 'cancelled')}>Cancel</Button>}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <EmptyState icon={<Music className="size-6" />} title="Nothing programmed" hint="Add a show below or switch to “all” to see the archive." />
          )}
        </Panel>

        <div className="grid gap-5">
          <ChartCard title="Tickets by show" subtitle="Seats sold in this view">
            <BarChart data={chart} horizontal tone="gold" format={(v) => `${v} tickets`} />
          </ChartCard>

          <Panel title="Add a show" subtitle="Publish to the programme">
            <form onSubmit={addShow} className="grid gap-3">
              <Input label="Title" value={form.title} onChange={(e: any) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Candlelit cello" required />
              <div className="grid grid-cols-2 gap-2">
                <Select label="Kind" value={form.kind} onChange={(e: any) => setForm({ ...form, kind: e.target.value })}>
                  {['Live music', 'DJ', 'Tasting', 'Screening', 'Listening', 'Talk'].map((k) => <option key={k} value={k}>{k}</option>)}
                </Select>
                <Select label="Venue" value={form.venue} onChange={(e: any) => setForm({ ...form, venue: e.target.value })}>
                  {['The Fireside Lounge', 'The Cellar', 'Terrace bar', 'Lumière', 'Screening room'].map((v) => <option key={v} value={v}>{v}</option>)}
                </Select>
              </div>
              <Input label="Starts" type="datetime-local" value={form.startsAt} onChange={(e: any) => setForm({ ...form, startsAt: e.target.value })} required />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Capacity" type="number" min={1} value={form.capacity} onChange={(e: any) => setForm({ ...form, capacity: e.target.value })} />
                <Input label="Price CHF" type="number" min={0} value={form.price} onChange={(e: any) => setForm({ ...form, price: e.target.value })} />
              </div>
              <Input label="Host" value={form.host} onChange={(e: any) => setForm({ ...form, host: e.target.value })} placeholder="Artist, sommelier or team" />
              <Button type="submit" icon={<Plus className="size-3.5" />} disabled={!form.title.trim()}>Add to programme</Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  )
}
