import { Check, Clock, Plus, Receipt, Users, Utensils } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { get, patch, post } from '../api'
import { Badge, Button, EmptyState, Input, Kpi, Panel, Segmented, Select } from '../ui'
import { FloorLegend, FloorPlan, type FloorFixture } from '../floor'

type Venue = 'lumiere' | 'terrace'

type TableRow = {
  id: string
  label: string
  seats: number
  area: string | null
  zone: string | null
  pos_x: number
  pos_y: number
  shape: string
  state: 'free' | 'reserved' | 'seated'
  guest_name: string | null
  booking_time: string | null
  reference: string | null
  open_tab: string | null
}

type Booking = { id: string; reference: string; table_id: string | null; table_label: string | null; guest_name: string; time: string; party: number; status: string; notes: string | null }
type MenuItem = { id: string; venue_id: string; name: string; description: string | null; category: string; price: number; available: number }
type Order = { id: string; reference: string; table_id: string | null; table_label: string | null; guest_name: string; covers: number; total: number; status: string; items: { name: string; price: number; qty: number }[] }

const VENUES: Record<Venue, { name: string; tagline: string; fixtures: FloorFixture[] }> = {
  lumiere: {
    name: 'Lumière',
    tagline: 'Fine dining · 19:00 – 23:00',
    fixtures: [
      { label: 'Kitchen pass', x: 13, y: 9, w: 24, h: 8, tone: 'warm' },
      { label: 'Bar', x: 85, y: 48, w: 13, h: 42, tone: 'cool' },
      { label: 'Entrance', x: 46, y: 93, w: 18, h: 6 },
    ],
  },
  terrace: {
    name: 'Terrace',
    tagline: 'All day · 11:00 – 22:00',
    fixtures: [
      { label: 'Terrace doors', x: 48, y: 7, w: 24, h: 7, tone: 'cool' },
      { label: 'Outdoor bar', x: 86, y: 46, w: 13, h: 34, tone: 'warm' },
      { label: 'Fire pit', x: 64, y: 82, w: 16, h: 10, tone: 'warm' },
    ],
  },
}

const chf = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(n) || 0)
const chf2 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 2 }).format(Number(n) || 0)

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function RestaurantPage() {
  const [date, setDate] = useState(today())
  const [venue, setVenue] = useState<Venue>('lumiere')
  const [data, setData] = useState<any>(null)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const [tabForm, setTabForm] = useState({ guest: '', menuId: '', qty: 1 })
  const [dish, setDish] = useState({ name: '', category: 'Mains', price: '' })

  const load = () =>
    get(`/api/admin/restaurant?date=${date}`)
      .then(setData)
      .catch((err: any) => setNotice(err.message))

  useEffect(() => {
    load()
  }, [date])

  const tables: TableRow[] = useMemo(() => (data?.tables ?? []).filter((t: TableRow) => (t as any).venue_id === venue), [data, venue])
  const menu: MenuItem[] = useMemo(() => (data?.menu ?? []).filter((m: MenuItem) => m.venue_id === venue), [data, venue])
  const orders: Order[] = useMemo(() => (data?.orders ?? []).filter((o: any) => o.venue_id === venue), [data, venue])
  const bookings: Booking[] = useMemo(
    () => (data?.reservations ?? []).filter((r: any) => r.venue_id === venue).sort((a: Booking, b: Booking) => String(a.time).localeCompare(String(b.time))),
    [data, venue],
  )

  const active = tables.find((t) => t.id === selectedId) ?? tables[0] ?? null
  const booking = active ? bookings.find((b) => b.table_id === active.id && ['confirmed', 'pending', 'seated'].includes(b.status)) ?? null : null
  const tab = active ? orders.find((o) => o.table_id === active.id && (o.status === 'open' || o.status === 'served')) ?? null : null
  const selectedDish = menu.find((m) => m.id === tabForm.menuId) ?? menu[0] ?? null

  const covers = bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'no_show').reduce((s, b) => s + Number(b.party), 0)
  const free = tables.filter((t) => t.state === 'free').length
  const takings = orders.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.total), 0)
  const openTabs = orders.filter((o) => o.status === 'open' || o.status === 'served')

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn()
      setNotice(message)
      await load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const setBookingStatus = (id: string, status: string) => act(() => patch(`/api/admin/dining/${id}`, { status }), `Cover marked ${status.replace('_', ' ')}.`)

  const openTab = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active || !selectedDish) return
    await act(
      () =>
        post('/api/admin/restaurant/orders', {
          venueId: venue,
          tableId: active.id,
          guestName: tabForm.guest || active.guest_name || 'Walk-in',
          covers: active.seats,
          items: [{ name: selectedDish.name, price: selectedDish.price, qty: tabForm.qty }],
        }),
      `Tab opened on table ${active.label}.`,
    )
    setTabForm({ guest: '', menuId: '', qty: 1 })
  }

  const setTabStatus = (id: string, status: string) => act(() => patch(`/api/admin/restaurant/orders/${id}`, { status }), `Tab marked ${status}.`)

  const toggleDish = (item: MenuItem) =>
    act(() => patch(`/api/admin/restaurant/menu/${item.id}`, { available: !item.available }), item.available ? `${item.name} taken off the menu.` : `${item.name} back on the menu.`)

  const addDish = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dish.name.trim() || !dish.price) return
    await act(() => post('/api/admin/restaurant/menu', { ...dish, venueId: venue, price: Number(dish.price) }), `${dish.name} added to the menu.`)
    setDish({ name: '', category: dish.category, price: '' })
  }

  const menuGroups = useMemo(() => {
    const map = new Map<string, MenuItem[]>()
    menu.forEach((m) => map.set(m.category, [...(map.get(m.category) ?? []), m]))
    return Array.from(map.entries())
  }, [menu])

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          label="restaurant-venue"
          value={venue}
          onChange={setVenue}
          options={[
            { value: 'lumiere', label: 'Lumière' },
            { value: 'terrace', label: 'Terrace' },
          ]}
        />
        <span className="hidden text-[11px] text-white/30 sm:inline">{VENUES[venue].tagline}</span>
        <Input label="Service date" type="date" value={date} onChange={(e: any) => setDate(e.target.value)} className="ml-auto w-auto" />
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-positive/25 bg-positive/[0.07] px-2.5 py-2 text-[11px] text-positive">
          <span className="size-1.5 animate-pulse rounded-full bg-positive" /> Floor live
        </span>
      </div>

      {notice && <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Tables" value={tables.length} hint={`${VENUES[venue].name} · ${tables.reduce((s, t) => s + Number(t.seats), 0)} seats`} tone="coral" icon={<Utensils className="size-4" />} />
        <Kpi label="Free now" value={free} hint="Ready to seat" tone="teal" icon={<Check className="size-4" />} />
        <Kpi label="Covers today" value={covers} hint={`${bookings.length} bookings`} tone="citrus" icon={<Users className="size-4" />} />
        <Kpi label="Open tabs" value={openTabs.length} hint="Food and drink on the floor" tone="azure" icon={<Receipt className="size-4" />} />
        <Kpi label="Takings today" value={chf(takings)} hint="Settled tabs, this venue" tone="gold" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel
          title="2D floor plan"
          subtitle="Tap a table to open its service panel. Colour is live from the day's covers."
          action={<Badge tone="live">service</Badge>}
        >
          <FloorPlan tables={tables} fixtures={VENUES[venue].fixtures} selectedId={active?.id ?? null} onSelect={setSelectedId} />
          <FloorLegend tables={tables} className="mt-4" />
        </Panel>

        <Panel
          title={active ? `Table ${active.label}` : 'Table service'}
          subtitle={active ? `${active.seats} seats · ${active.zone ?? active.area ?? 'Main floor'} · ${active.shape === 'booth' ? 'Booth' : 'Round'}` : 'Pick a table on the plan'}
          action={active && <Badge tone={active.state}>{active.state}</Badge>}
        >
          {!active ? (
            <EmptyState icon={<Utensils className="size-6" />} title="No table selected" hint="Choose a table on the floor plan to see the guest, the tab and the next action." />
          ) : (
            <div className="grid gap-4">
              <div className="pms-inset p-3.5">
                {booking ? (
                  <div className="grid gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13px] text-white/85">{booking.guest_name}</span>
                      <Badge tone={booking.status}>{booking.status}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/40">
                      <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {String(booking.time).slice(0, 5)}</span>
                      <span>Party of {booking.party}</span>
                      <span className="font-mono text-[10px] text-glow/60">{booking.reference}</span>
                    </div>
                    {booking.notes && <p className="text-[11.5px] leading-relaxed text-white/45">{booking.notes}</p>}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] text-white/70">{active.guest_name ? `${active.guest_name} is seated` : 'Table is free'}</p>
                      <p className="mt-0.5 text-[11px] text-white/30">{active.label} · {active.seats} seats · {active.zone ?? active.area}</p>
                    </div>
                    <Badge tone={active.state}>{active.state}</Badge>
                  </div>
                )}
              </div>

              {tab && (
                <div className="rounded-xl border border-azure/20 bg-azure/[0.05] p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-azure"><Receipt className="size-3.5" /> Open tab · {tab.reference}</span>
                    <span className="font-display text-[17px] text-white">{chf2(tab.total)}</span>
                  </div>
                  <ul className="mt-2.5 grid gap-1.5 text-[11.5px] text-white/55">
                    {tab.items.map((item, i) => (
                      <li key={i} className="flex justify-between gap-3">
                        <span>{item.qty} × {item.name}</span>
                        <span className="tabular-nums text-white/40">{chf2(item.price * item.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex gap-1.5">
                    {tab.status === 'open' && <Button size="sm" variant="secondary" onClick={() => setTabStatus(tab.id, 'served')}>Served</Button>}
                    <Button size="sm" onClick={() => setTabStatus(tab.id, 'paid')}>Settle {chf2(tab.total)}</Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {booking && booking.status !== 'seated' && (
                  <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => setBookingStatus(booking.id, 'seated')}>Seat party</Button>
                )}
                {booking && (
                  <Button size="sm" variant="secondary" onClick={() => setBookingStatus(booking.id, 'completed')}>Clear table</Button>
                )}
                {booking && (
                  <Button size="sm" variant="ghost" className="text-negative/70 hover:text-negative" onClick={() => setBookingStatus(booking.id, 'cancelled')}>Cancel cover</Button>
                )}
                {!booking && !tab && <p className="text-[11.5px] text-white/35">No cover assigned. Open a walk-in tab below, or seat a booking from the service list.</p>}
              </div>

              {!tab && (
                <form onSubmit={openTab} className="grid gap-3 border-t border-white/[0.06] pt-4">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/35">Open a walk-in tab</p>
                  <Input label="Guest" value={tabForm.guest} onChange={(e: any) => setTabForm({ ...tabForm, guest: e.target.value })} placeholder="Name on the tab" />
                  <div className="grid grid-cols-[1fr_74px] gap-2">
                    <Select label="Item" value={selectedDish?.id ?? ''} onChange={(e: any) => setTabForm({ ...tabForm, menuId: e.target.value })}>
                      {menu.filter((m) => m.available).map((m) => (
                        <option key={m.id} value={m.id}>{m.name} · {chf2(m.price)}</option>
                      ))}
                    </Select>
                    <Input label="Qty" type="number" min={1} max={20} value={tabForm.qty} onChange={(e: any) => setTabForm({ ...tabForm, qty: Math.max(1, Number(e.target.value)) })} />
                  </div>
                  <Button type="submit" size="sm" icon={<Plus className="size-3.5" />} disabled={!menu.length}>Open tab</Button>
                </form>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr]">
        <Panel title="Menu" subtitle={`${menu.length} dishes · ${menu.filter((m) => m.available).length} available`} action={<Badge tone="available">kitchen</Badge>} bodyClassName="p-3 md:p-4">
          <div className="grid gap-4">
            {menuGroups.map(([category, items]) => (
              <div key={category}>
                <p className="mb-2 flex items-center gap-2 text-[9.5px] uppercase tracking-[0.2em] text-white/30">
                  <span className="h-px w-4 bg-coral/50" /> {category}
                </p>
                <ul className="grid gap-1">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-white/[0.03]">
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-[12.5px] ${item.available ? 'text-white/80' : 'text-white/35 line-through'}`}>{item.name}</p>
                        {item.description && <p className="truncate text-[10.5px] text-white/30">{item.description}</p>}
                      </div>
                      <span className="shrink-0 tabular-nums text-[12px] text-gold/80">{chf2(item.price)}</span>
                      <button
                        type="button"
                        onClick={() => toggleDish(item)}
                        aria-pressed={!!item.available}
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] uppercase tracking-wider transition ${item.available ? 'border-positive/30 bg-positive/10 text-positive' : 'border-white/10 bg-white/5 text-white/35'}`}
                      >
                        {item.available ? 'on' : 'off'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!menu.length && <EmptyState title="No dishes yet" hint="Add the first dish below." />}
          </div>

          <form onSubmit={addDish} className="mt-4 grid gap-2.5 border-t border-white/[0.06] pt-4 sm:grid-cols-[1fr_120px_92px_auto] sm:items-end">
            <Input label="New dish" value={dish.name} onChange={(e: any) => setDish({ ...dish, name: e.target.value })} placeholder="e.g. Braised venison" />
            <Select label="Course" value={dish.category} onChange={(e: any) => setDish({ ...dish, category: e.target.value })}>
              {['Starters', 'Mains', 'Desserts', 'Cellar', 'Coffee', 'Pastry', 'Plates', 'Drinks'].map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Input label="CHF" type="number" min={0} step={0.5} value={dish.price} onChange={(e: any) => setDish({ ...dish, price: e.target.value })} />
            <Button type="submit" size="sm" icon={<Plus className="size-3.5" />} disabled={!dish.name.trim() || !dish.price}>Add</Button>
          </form>
        </Panel>

        <Panel title="Service list" subtitle={`${bookings.length} covers booked for ${date}`} bodyClassName="p-2 md:p-3">
          {bookings.length ? (
            <ul className="grid gap-1.5">
              {bookings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3 py-2.5">
                  <span className="w-11 shrink-0 text-[12px] tabular-nums text-white/60">{String(b.time).slice(0, 5)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-white/85">{b.guest_name}</p>
                    <p className="text-[10.5px] text-white/30">
                      {b.table_label ? `Table ${b.table_label}` : 'Unassigned'} · party of {b.party}
                    </p>
                  </div>
                  <Badge tone={b.status}>{b.status}</Badge>
                  <div className="flex gap-1">
                    {b.status !== 'seated' && b.status !== 'completed' && <Button size="sm" variant="secondary" onClick={() => setBookingStatus(b.id, 'seated')}>Seat</Button>}
                    {b.status !== 'completed' && b.status !== 'cancelled' && <Button size="sm" variant="ghost" onClick={() => setBookingStatus(b.id, 'completed')}>Done</Button>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No covers booked" hint="Restaurant reservations for this date will appear here." />
          )}
        </Panel>
      </div>
    </div>
  )
}
