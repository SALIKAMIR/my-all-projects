import { Check, Coffee, Plus, Receipt, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { get, patch, post } from '../api'
import { Badge, Button, EmptyState, Input, Kpi, Panel, Select } from '../ui'
import { FloorLegend, FloorPlan, type FloorFixture } from '../floor'

type TableRow = {
  id: string
  label: string
  seats: number
  zone: string | null
  area: string | null
  pos_x: number
  pos_y: number
  shape: string
  state: 'free' | 'reserved' | 'seated'
  guest_name: string | null
}
type MenuItem = { id: string; venue_id: string; name: string; description: string | null; category: string; price: number; available: number }
type Order = { id: string; reference: string; table_id: string | null; table_label: string | null; guest_name: string; covers: number; total: number; status: string; items: { name: string; price: number; qty: number }[] }

const FIXTURES: FloorFixture[] = [
  { label: 'Espresso bar', x: 50, y: 8, w: 30, h: 7, tone: 'warm' },
  { label: 'Pastry case', x: 13, y: 78, w: 18, h: 8, tone: 'warm' },
  { label: 'Window bench', x: 50, y: 92, w: 34, h: 5, tone: 'cool' },
]

const chf = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(n) || 0)
const chf2 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 2 }).format(Number(n) || 0)

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function CafePage() {
  const [date, setDate] = useState(today())
  const [data, setData] = useState<any>(null)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ guest: '', menuId: '', qty: 1 })

  const load = () =>
    get(`/api/admin/restaurant?date=${date}`)
      .then(setData)
      .catch((err: any) => setNotice(err.message))

  useEffect(() => {
    load()
  }, [date])

  const tables: TableRow[] = useMemo(() => (data?.tables ?? []).filter((t: any) => t.venue_id === 'cafe'), [data])
  const menu: MenuItem[] = useMemo(() => (data?.menu ?? []).filter((m: MenuItem) => m.venue_id === 'cafe'), [data])
  const orders: Order[] = useMemo(() => (data?.orders ?? []).filter((o: any) => o.venue_id === 'cafe'), [data])
  const live = orders.filter((o) => o.status === 'open' || o.status === 'served')

  const active = tables.find((t) => t.id === selectedId) ?? tables[0] ?? null
  const tab = active ? live.find((o) => o.table_id === active.id) ?? null : null
  const selectedItem = menu.find((m) => m.id === form.menuId) ?? menu[0] ?? null

  const seatCovers = live.reduce((s, o) => s + Number(o.covers), 0)
  const takings = orders.filter((o) => o.status === 'paid').reduce((s, o) => s + Number(o.total), 0)

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn()
      setNotice(message)
      await load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const openTab = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!active || !selectedItem) return
    await act(
      () =>
        post('/api/admin/restaurant/orders', {
          venueId: 'cafe',
          tableId: active.id,
          guestName: form.guest || 'Walk-in',
          covers: active.seats,
          items: [{ name: selectedItem.name, price: selectedItem.price, qty: form.qty }],
        }),
      `Tab opened on ${active.label}.`,
    )
    setForm({ guest: '', menuId: '', qty: 1 })
  }

  const setTabStatus = (id: string, status: string) => act(() => patch(`/api/admin/restaurant/orders/${id}`, { status }), `Tab marked ${status}.`)
  const toggleDish = (item: MenuItem) =>
    act(() => patch(`/api/admin/restaurant/menu/${item.id}`, { available: !item.available }), item.available ? `${item.name} taken off the counter.` : `${item.name} back on the counter.`)

  const groups = useMemo(() => {
    const map = new Map<string, MenuItem[]>()
    menu.forEach((m) => map.set(m.category, [...(map.get(m.category) ?? []), m]))
    return Array.from(map.entries())
  }, [menu])

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-[12px] text-white/55">
          <span className="grid size-9 place-items-center rounded-xl border border-coral/25 bg-coral/10 text-coral"><Coffee className="size-4" /></span>
          Café & bar <span className="text-white/25">·</span> <span className="text-[11px] text-white/30">07:00 – 23:00, counter and terrace</span>
        </span>
        <Input label="Service date" type="date" value={date} onChange={(e: any) => setDate(e.target.value)} className="ml-auto w-auto" />
        <Badge tone="live">counter open</Badge>
      </div>

      {notice && <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Café tables" value={tables.length} hint={`${tables.reduce((s, t) => s + Number(t.seats), 0)} seats inside and out`} tone="coral" icon={<Coffee className="size-4" />} />
        <Kpi label="Free now" value={tables.filter((t) => t.state === 'free').length} hint="Ready for walk-ins" icon={<Check className="size-4" />} />
        <Kpi label="Open tabs" value={live.length} hint={`${seatCovers} covers in the room`} tone="azure" icon={<Receipt className="size-4" />} />
        <Kpi label="Takings today" value={chf(takings)} hint="Settled café tabs" tone="citrus" icon={<Users className="size-4" />} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Panel title="2D café plan" subtitle="Counter, window and lounge tables with live service state" action={<Badge tone="seated">{tables.filter((t) => t.state === 'seated').length} seated</Badge>}>
          <FloorPlan tables={tables} fixtures={FIXTURES} selectedId={active?.id ?? null} onSelect={setSelectedId} minHeight={400} />
          <FloorLegend tables={tables} className="mt-4" />
        </Panel>

        <Panel
          title={active ? `Table ${active.label}` : 'Counter'}
          subtitle={active ? `${active.seats} seats · ${active.zone ?? 'Lounge'}` : 'Pick a table'}
          action={active && <Badge tone={active.state}>{active.state}</Badge>}
        >
          {!active ? (
            <EmptyState icon={<Coffee className="size-6" />} title="No table selected" />
          ) : (
            <div className="grid gap-4">
              <div className="pms-inset flex items-center justify-between gap-3 p-3.5">
                <div>
                  <p className="text-[12.5px] text-white/80">{tab ? `${tab.guest_name} · ${tab.reference}` : active.guest_name ?? 'Free table'}</p>
                  <p className="mt-0.5 text-[11px] text-white/30">Table {active.label} · {active.seats} seats · {active.zone ?? active.area}</p>
                </div>
                <Badge tone={active.state}>{active.state}</Badge>
              </div>

              {tab && (
                <div className="rounded-xl border border-azure/20 bg-azure/[0.05] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] uppercase tracking-[0.16em] text-azure">Open tab</span>
                    <span className="font-display text-[18px] text-white">{chf2(tab.total)}</span>
                  </div>
                  <ul className="mt-2 grid gap-1 text-[11.5px] text-white/55">
                    {tab.items.map((item, i) => <li key={i} className="flex justify-between gap-3"><span>{item.qty} × {item.name}</span><span className="text-white/40">{chf2(item.price * item.qty)}</span></li>)}
                  </ul>
                  <div className="mt-3 flex gap-1.5">
                    {tab.status === 'open' && <Button size="sm" variant="secondary" onClick={() => setTabStatus(tab.id, 'served')}>Served</Button>}
                    <Button size="sm" onClick={() => setTabStatus(tab.id, 'paid')}>Take payment</Button>
                  </div>
                </div>
              )}

              {!tab && (
                <form onSubmit={openTab} className="grid gap-3 border-t border-white/[0.06] pt-4">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/35">Open a tab</p>
                  <Input label="Guest" value={form.guest} onChange={(e: any) => setForm({ ...form, guest: e.target.value })} placeholder="Name on the tab" />
                  <div className="grid grid-cols-[1fr_74px] gap-2">
                    <Select label="Item" value={selectedItem?.id ?? ''} onChange={(e: any) => setForm({ ...form, menuId: e.target.value })}>
                      {menu.filter((m) => m.available).map((m) => <option key={m.id} value={m.id}>{m.name} · {chf2(m.price)}</option>)}
                    </Select>
                    <Input label="Qty" type="number" min={1} max={20} value={form.qty} onChange={(e: any) => setForm({ ...form, qty: Math.max(1, Number(e.target.value)) })} />
                  </div>
                  <Button type="submit" size="sm" icon={<Plus className="size-3.5" />} disabled={!menu.length}>Open tab</Button>
                </form>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1.15fr]">
        <Panel title="Counter & kitchen menu" subtitle={`${menu.length} lines · tap a chip to hide a line`} bodyClassName="p-3 md:p-4">
          <div className="grid gap-4">
            {groups.map(([category, items]) => (
              <div key={category}>
                <p className="mb-2 flex items-center gap-2 text-[9.5px] uppercase tracking-[0.2em] text-white/30"><span className="h-px w-4 bg-coral/50" /> {category}</p>
                <ul className="grid gap-1">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-white/[0.03]">
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-[12.5px] ${item.available ? 'text-white/80' : 'text-white/35 line-through'}`}>{item.name}</p>
                        {item.description && <p className="truncate text-[10.5px] text-white/30">{item.description}</p>}
                      </div>
                      <span className="shrink-0 tabular-nums text-[12px] text-gold/80">{chf2(item.price)}</span>
                      <button type="button" onClick={() => toggleDish(item)} aria-pressed={!!item.available} className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] uppercase tracking-wider transition ${item.available ? 'border-positive/30 bg-positive/10 text-positive' : 'border-white/10 bg-white/5 text-white/35'}`}>
                        {item.available ? 'on' : 'off'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Café tabs" subtitle={`${live.length} open · ${orders.length} on the book today`} bodyClassName="p-2 md:p-3">
          {orders.length ? (
            <ul className="grid gap-1.5">
              {orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-[10px] text-white/55">{o.table_label ?? '—'}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-white/85">{o.guest_name || 'Walk-in'} <span className="text-white/25">· {o.items.length} item{o.items.length === 1 ? '' : 's'}</span></p>
                    <p className="font-mono text-[10px] text-glow/50">{o.reference}</p>
                  </div>
                  <span className="tabular-nums text-[12.5px] text-white/70">{chf2(o.total)}</span>
                  <Badge tone={o.status}>{o.status}</Badge>
                  <div className="flex gap-1">
                    {o.status === 'open' && <Button size="sm" variant="secondary" onClick={() => setTabStatus(o.id, 'served')}>Served</Button>}
                    {o.status !== 'paid' && o.status !== 'void' && <Button size="sm" variant="ghost" onClick={() => setTabStatus(o.id, 'paid')}>Paid</Button>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No tabs yet" hint="Open a tab from a table on the plan." />
          )}
        </Panel>
      </div>
    </div>
  )
}
