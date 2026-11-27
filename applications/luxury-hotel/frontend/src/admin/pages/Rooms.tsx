import { BedDouble, DoorOpen, Globe, Save, Wrench } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { BarChart, ChartCard } from '../charts'
import { get, patch } from '../api'
import { Badge, Button, Kpi, Panel, Segmented } from '../ui'

type RoomType = { id: string; slug: string; name: string; base_rate: number; max_adults: number; max_children: number; active: number; sort_order: number }
type Room = { id: string; number: string; floor: number; status: string; housekeeping: string; room_type: string; room_type_slug: string; base_rate: number }

export function RoomsPage() {
  const [types, setTypes] = useState<RoomType[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [draft, setDraft] = useState<Record<string, number>>({})
  const [kpis, setKpis] = useState<any>(null)
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'all' | 'sellable' | 'out'>('all')
  const [loaded, setLoaded] = useState(false)

  const load = () =>
    Promise.all([get('/api/admin/rooms'), get('/api/admin/dashboard')])
      .then(([r, d]: any[]) => {
        setTypes(r.roomTypes ?? [])
        setRooms(r.rooms ?? [])
        setDraft(Object.fromEntries((r.roomTypes ?? []).map((t: RoomType) => [t.slug, Number(t.base_rate)])))
        setKpis(d.kpis ?? null)
      })
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const money0 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(n) || 0)

  const save = async (slug: string) => {
    try {
      await patch(`/api/admin/room-types/${slug}`, { baseRate: Number(draft[slug]) })
      setNotice('Rate saved — the public website now quotes the new price.')
      load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const toggleLive = async (t: RoomType) => {
    await patch(`/api/admin/room-types/${t.slug}`, { active: !t.active })
    setNotice(t.active ? `${t.name} hidden from the website.` : `${t.name} published to the website.`)
    load()
  }

  const visibleRooms = useMemo(
    () => rooms.filter((r) => (filter === 'all' ? true : filter === 'out' ? r.status === 'out_of_order' : r.status !== 'out_of_order')),
    [rooms, filter],
  )

  const rateChart = types.map((t) => ({ label: t.name.replace(' Room', '').replace(' Suite', ''), value: Number(t.base_rate) }))

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Occupancy" value={`${kpis?.occupancyPct ?? 0}%`} hint={`${kpis?.occupiedRooms ?? 0} of ${kpis?.totalRooms ?? 0} keys in use`} icon={<BedDouble className="size-4" />} />
        <Kpi label="Sellable keys" value={Math.max(0, Number(kpis?.totalRooms ?? 0) - Number(kpis?.outOfOrder ?? 0))} hint="Rooms not out of order" tone="violet" icon={<DoorOpen className="size-4" />} />
        <Kpi label="Room types" value={types.length} hint="Published price points" tone="gold" icon={<Globe className="size-4" />} />
        <Kpi label="Out of order" value={kpis?.outOfOrder ?? 0} hint="Blocked for maintenance" icon={<Wrench className="size-4" />} />
      </div>

      {notice && (
        <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Panel
          title="Rates & inventory"
          subtitle="Edit a nightly rate; the public site reads the same record"
          action={<span className="hidden items-center gap-1.5 text-[10.5px] text-white/30 sm:inline-flex"><Globe className="size-3" /> Live on website</span>}
          bodyClassName="p-2 md:p-3"
        >
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Room type', 'Keys', 'Nightly rate', 'Sleeps', 'Website', ''].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {types.map((t) => {
                  const count = rooms.filter((r) => r.room_type_slug === t.slug).length
                  return (
                    <tr key={t.slug} className="border-t border-white/[0.05]">
                      <td className="px-3 py-3">
                        <div className="text-white/85">{t.name}</div>
                        <div className="font-mono text-[10px] text-white/25">{t.slug}</div>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-white/55">{count}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10.5px] text-white/35">CHF</span>
                          <input
                            type="number"
                            min={0}
                            step={5}
                            value={draft[t.slug] ?? Number(t.base_rate)}
                            onChange={(e) => setDraft({ ...draft, [t.slug]: Number(e.target.value) })}
                            className="w-24 rounded-lg border border-white/10 bg-void/60 px-2 py-1.5 text-[12.5px] tabular-nums text-white focus:border-glow/50 focus:outline-none"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-3 text-white/50">{t.max_adults} adults{t.max_children ? ` + ${t.max_children}` : ''}</td>
                      <td className="px-3 py-3">
                        <button type="button" onClick={() => toggleLive(t)} aria-pressed={!!t.active}>
                          <Badge tone={t.active ? 'confirmed' : 'cancelled'}>{t.active ? 'live' : 'hidden'}</Badge>
                        </button>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Button size="sm" variant="secondary" icon={<Save className="size-3" />} onClick={() => save(t.slug)} disabled={Number(draft[t.slug]) === Number(t.base_rate)}>
                          Save
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 px-2 text-[11px] text-white/25">Saved rates apply to new quotes immediately. Existing reservations keep the price they were booked at.</p>
        </Panel>

        <ChartCard title="Nightly rate by room type" subtitle="Current published base rate in CHF">
          <BarChart data={rateChart} format={money0} horizontal tone="gold" />
        </ChartCard>
      </div>

      <Panel
        title="The keys"
        subtitle={`${rooms.length} physical rooms across ${types.length} types`}
        action={
          <Segmented
            label="room-filter"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'sellable', label: 'Sellable' },
              { value: 'out', label: 'Out' },
            ]}
          />
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleRooms.map((r) => (
            <div key={r.id} className="pms-inset flex items-center gap-3 px-3.5 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-gradient-to-br from-glow/12 to-glow-2/10 font-display text-[15px] text-white/85">
                {r.number}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] text-white/80">{r.room_type}</div>
                <div className="text-[10px] text-white/30">Floor {r.floor} · {money0(Number(r.base_rate))}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge tone={r.status}>{r.status.replace(/_/g, ' ')}</Badge>
                <Badge tone={r.housekeeping}>{r.housekeeping}</Badge>
              </div>
            </div>
          ))}
        </div>
        {!loaded && <div className="mt-2 h-20 animate-pulse rounded-xl bg-white/[0.03]" />}
      </Panel>
    </div>
  )
}
