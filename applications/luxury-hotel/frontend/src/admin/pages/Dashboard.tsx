import { ArrowUpRight, BedDouble, CalendarDays, LogIn, LogOut, Sparkles, TrendingUp, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'

import { get, patch } from '../api'
import { AreaChart, BarChart, ChartCard, Donut, Gauge, Sparkline, StackedBar } from '../charts'
import { Button, EmptyState, Kpi, Panel, Segmented } from '../ui'

const HOUSE_COLORS: Record<string, string> = {
  clean: '#5fd39b',
  inspected: '#4fd1c5',
  dirty: '#d9b678',
  out_of_order: '#ff7a6b',
}

export function DashboardPage() {
  const [data, setData] = useState<any>(null)
  const [mode, setMode] = useState<'occupancy' | 'revenue'>('occupancy')

  const load = () => get('/api/admin/dashboard').then(setData).catch(() => {})
  useEffect(() => {
    load()
  }, [])

  if (!data) return <DashboardSkeleton />

  const k = data.kpis
  const currency = data.property?.currency ?? 'CHF'
  const money0 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(n) || 0)
  const money2 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(n) || 0)

  const series = (data.series ?? []) as { date: string; occupied: number; revenue: number }[]
  const occupancySeries = series.map((s) => ({ label: dayLabel(s.date), value: s.occupied }))
  const revenueSeries = series.map((s) => ({ label: dayLabel(s.date), value: Math.round(s.revenue) }))
  const active = mode === 'occupancy' ? occupancySeries : revenueSeries

  const thisWeek = series.slice(-7).reduce((a, s) => a + s.occupied, 0) / Math.max(1, series.slice(-7).length)
  const lastWeek = series.slice(-14, -7).reduce((a, s) => a + s.occupied, 0) / Math.max(1, series.slice(-14, -7).length)
  const trend = lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : 0

  const hk = (data.housekeeping ?? []) as { status: string; count: number }[]
  const housekeeping = hk.map((h) => ({ label: h.status.replace(/_/g, ' '), value: Number(h.count), color: HOUSE_COLORS[h.status] ?? '#64748b' }))
  const dept = (data.departmentRevenue ?? []) as { department: string; amount: number }[]

  const checkIn = async (id: string) => {
    await patch(`/api/admin/reservations/${id}/status`, { status: 'checked_in' })
    load()
  }
  const checkOut = async (id: string) => {
    await patch(`/api/admin/reservations/${id}/status`, { status: 'checked_out' })
    load()
  }

  return (
    <div className="grid gap-5">
      {/* Greeting strip */}
      <section className="pms-card relative overflow-hidden px-5 py-6 md:px-7 md:py-7">
        <span className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-glow/10 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-28 right-24 size-64 rounded-full bg-glow-2/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-glow/70">{greeting()} · {formatDate(data.today)}</p>
            <h1 className="mt-2 font-display text-[30px] leading-tight text-white md:text-[36px]">{data.property?.name ?? 'Your property'}</h1>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-white/45">
              {k.arrivals} arrival{k.arrivals === 1 ? '' : 's'} and {k.departures} departure{k.departures === 1 ? '' : 's'} today. {k.availableRooms} of {k.totalRooms} rooms are ready to sell.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/admin/reservations" className="inline-flex items-center gap-1.5 rounded-lg border border-glow/35 bg-glow/10 px-3 py-2 text-[12px] text-glow transition hover:bg-glow/15">
                <CalendarDays className="size-3.5" /> Front desk
              </Link>
              <Link to="/admin/rack" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/70 transition hover:text-white">
                <BedDouble className="size-3.5" /> Open the rack
              </Link>
              <Link to="/admin/reports" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/70 transition hover:text-white">
                <TrendingUp className="size-3.5" /> Performance
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <Gauge value={k.occupancyPct} label="Occupancy" />
            <div className="grid gap-3 text-[12px]">
              <MiniStat label="In house" value={k.inHouse} icon={<Users className="size-3.5" />} />
              <MiniStat label="Arrivals" value={k.arrivals} icon={<LogIn className="size-3.5" />} />
              <MiniStat label="Departures" value={k.departures} icon={<LogOut className="size-3.5" />} />
            </div>
          </div>
        </div>
      </section>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Room revenue"
          value={money0(k.roomRevenue)}
          hint={`${money2(k.totalRevenue)} posted across all departments`}
          icon={<Wallet className="size-4" />}
          spark={<Sparkline values={revenueSeries.map((r) => r.value)} tone="teal" width={120} />}
        />
        <Kpi
          label="ADR"
          value={money0(k.adr)}
          hint="Average daily rate, occupied nights"
          tone="violet"
          icon={<TrendingUp className="size-4" />}
          spark={<Sparkline values={occupancySeries.map((r) => r.value)} tone="violet" width={120} />}
        />
        <Kpi
          label="RevPAR"
          value={money0(k.revpar)}
          hint={`${k.cleanRooms} clean · ${k.dirtyRooms} to service`}
          tone="gold"
          icon={<Sparkles className="size-4" />}
        />
        <Kpi
          label="Payments today"
          value={money0(k.paymentsToday)}
          hint={`${k.pendingReservations} pending reservation${k.pendingReservations === 1 ? '' : 's'}`}
          icon={<CalendarDays className="size-4" />}
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="grid gap-5 xl:col-span-2">
          <ChartCard
            title={mode === 'occupancy' ? 'Occupied rooms' : 'Room revenue'}
            subtitle="The last fourteen nights, from confirmed and stayed reservations"
            action={
              <div className="flex items-center gap-3">
                <span className={`hidden text-[11px] sm:inline ${trend >= 0 ? 'text-positive' : 'text-negative'}`}>
                  {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}% week on week
                </span>
                <Segmented
                  label="dashboard-mode"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'occupancy', label: 'Rooms' },
                    { value: 'revenue', label: 'Revenue' },
                  ]}
                />
              </div>
            }
          >
            <AreaChart
              data={active}
              tone={mode === 'occupancy' ? 'teal' : 'violet'}
              height={250}
              format={(v) => (mode === 'occupancy' ? `${v} rooms` : money0(v))}
              max={mode === 'occupancy' ? Math.max(k.totalRooms, 4) : undefined}
            />
          </ChartCard>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel
              title="Arriving today"
              subtitle={`${data.arrivals?.length ?? 0} expected`}
              action={<Link to="/admin/reservations" className="text-[11px] text-glow/80 hover:text-glow">All bookings</Link>}
              bodyClassName="p-3"
            >
              {data.arrivals?.length ? (
                <ul className="grid gap-1">
                  {data.arrivals.map((r: any) => (
                    <li key={r.id} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-white/[0.03]">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-glow/20 bg-glow/10 text-[11px] text-glow">
                        {initials(r.guest)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] text-white/85">{r.guest}</div>
                        <div className="truncate text-[10.5px] text-white/35">{r.room_type ?? 'Unassigned'} · {r.room_number ?? '—'} · {r.reference}</div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => checkIn(r.id)}>Check in</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-3"><EmptyState title="No arrivals today" hint="Walk-ins can be created from Reservations." /></div>
              )}
            </Panel>

            <Panel
              title="Departing today"
              subtitle={`${data.departures?.length ?? 0} checking out`}
              bodyClassName="p-3"
            >
              {data.departures?.length ? (
                <ul className="grid gap-1">
                  {data.departures.map((r: any) => (
                    <li key={r.id} className="flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-white/[0.03]">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-glow-2/20 bg-glow-2/10 text-[11px] text-[#b9afff]">
                        {initials(r.guest)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12.5px] text-white/85">{r.guest}</div>
                        <div className="truncate text-[10.5px] text-white/35">Room {r.room_number ?? '—'} · {r.reference}</div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => checkOut(r.id)}>Check out</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-3"><EmptyState title="No departures today" hint="An easy morning for housekeeping." /></div>
              )}
            </Panel>
          </div>
        </div>

        <div className="grid gap-5">
          <ChartCard title="Housekeeping" subtitle="Every room in the property">
            <div className="grid gap-5">
              <Donut segments={housekeeping} centerValue={String(k.totalRooms)} centerLabel="Rooms" />
              <StackedBar parts={housekeeping} />
            </div>
          </ChartCard>

          <ChartCard title="Revenue by department" subtitle="Posted to guest folios">
            {dept.length ? (
              <BarChart data={dept.map((d) => ({ label: d.department, value: Number(d.amount) }))} format={money0} horizontal tone="violet" />
            ) : (
              <EmptyState title="No departmental charges yet" hint="Spa, dining and experiences appear here once posted." />
            )}
          </ChartCard>

          <Panel title="Activity" subtitle="Latest notifications" bodyClassName="p-3">
            {data.notifications?.length ? (
              <ul className="grid gap-1">
                {data.notifications.slice(0, 5).map((n: any) => (
                  <li key={n.id} className="rounded-lg px-2 py-2 transition hover:bg-white/[0.03]">
                    <div className="flex items-center gap-2">
                      <span className="size-1.5 rounded-full bg-glow shadow-[0_0_8px_#4fd1c5]" />
                      <span className="text-[12px] text-white/80">{n.title}</span>
                      <span className="ml-auto text-[10px] text-white/25">{timeAgo(n.created_at)}</span>
                    </div>
                    <p className="mt-1 pl-3.5 text-[11px] leading-relaxed text-white/35">{n.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Quiet for now" hint="Guest requests and system events will show here." />
            )}
          </Panel>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-[11px] text-white/25">
        <span>Occupancy is calculated against sellable rooms, excluding out-of-order inventory.</span>
        <Link to="/admin/finance" className="inline-flex items-center gap-1 text-glow/70 hover:text-glow">Open folios <ArrowUpRight className="size-3" /></Link>
      </div>
    </div>
  )
}

function MiniStat({ label, value, icon }: { label: string; value: React.ReactNode; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-7 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] text-white/40">{icon}</span>
      <div>
        <div className="font-display text-[17px] leading-none text-white">{value}</div>
        <div className="text-[9px] uppercase tracking-[0.16em] text-white/30">{label}</div>
      </div>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="grid animate-pulse gap-5">
      <div className="pms-card h-44" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="pms-card h-28" />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="pms-card h-[360px] xl:col-span-2" />
        <div className="pms-card h-[360px]" />
      </div>
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

function dayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function formatDate(iso: string) {
  if (!iso) return ''
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

function initials(name?: string) {
  return (name ?? 'Guest').split(' ').map((s) => s[0]).slice(0, 2).join('')
}

function timeAgo(iso: string) {
  if (!iso) return ''
  const then = new Date(iso.replace(' ', 'T')).getTime()
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000))
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  if (mins < 1440) return `${Math.round(mins / 60)}h`
  return `${Math.round(mins / 1440)}d`
}
