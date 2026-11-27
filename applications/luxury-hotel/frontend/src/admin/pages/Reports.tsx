import { useEffect, useState } from 'react'

import { get } from '../api'
import { AreaChart, BarChart, ChartCard, Donut, Sparkline } from '../charts'
import { EmptyState, Input, Kpi, Panel, Segmented, Toolbar } from '../ui'

export function ReportsPage() {
  const [data, setData] = useState<any>(null)
  const [range, setRange] = useState<'7' | '30' | '90'>('30')
  const [custom, setCustom] = useState<{ from: string; to: string }>({ from: '', to: '' })

  useEffect(() => {
    const to = custom.to || new Date().toISOString().slice(0, 10)
    const start = new Date()
    start.setDate(start.getDate() - Number(range))
    const from = custom.from || start.toISOString().slice(0, 10)
    get(`/api/admin/reports?from=${from}&to=${to}`).then(setData).catch(() => {})
  }, [range, custom])

  if (!data) return <div className="pms-card h-80 animate-pulse" />

  const money0 = (n: number) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(n) || 0)
  const occupancy = (data.occupancy ?? []).map((o: any) => ({ label: dayLabel(o.date), value: Number(o.occupied) }))
  const types = (data.byType ?? []).map((t: any) => ({ label: t.name ?? 'Room', value: Number(t.revenue) }))
  const sources = (data.bySource ?? []).map((s: any, i: number) => ({
    label: s.source ?? 'direct',
    value: Number(s.bookings),
    color: ['#4fd1c5', '#8b7bff', '#d9b678', '#5fd39b', '#ff7a6b'][i % 5],
  }))
  const payments = (data.payments ?? []).map((p: any) => ({ label: p.method, value: Number(p.amount) }))

  return (
    <div className="grid gap-5">
      <Toolbar className="mb-0">
        <Segmented
          label="report-range"
          value={range}
          onChange={(v) => {
            setRange(v)
            setCustom({ from: '', to: '' })
          }}
          options={[
            { value: '7', label: '7 days' },
            { value: '30', label: '30 days' },
            { value: '90', label: '90 days' },
          ]}
        />
        <div className="ml-auto flex flex-wrap items-end gap-2">
          <Input type="date" value={custom.from} onChange={(e: any) => setCustom({ ...custom, from: e.target.value })} className="w-auto" />
          <span className="pb-2 text-white/25">→</span>
          <Input type="date" value={custom.to} onChange={(e: any) => setCustom({ ...custom, to: e.target.value })} className="w-auto" />
        </div>
      </Toolbar>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Reservations" value={data.summary?.reservations ?? 0} hint={`${data.summary?.cancelled ?? 0} cancelled in range`} />
        <Kpi label="Revenue" value={money0(data.summary?.revenue)} hint={`Average ${money0(data.summary?.avg)} per booking`} tone="violet" />
        <Kpi label="ADR" value={money0(data.adr)} hint="Average daily rate" tone="gold" />
        <Kpi label="RevPAR" value={money0(data.revpar)} hint={`${data.occupancyPct}% occupancy`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <ChartCard
          title="Occupancy"
          subtitle={`${data.from} → ${data.to} · ${data.occupancyPct}% average`}
          className="xl:col-span-2"
          action={<Sparkline values={occupancy.map((o: any) => o.value)} width={110} />}
        >
          <AreaChart data={occupancy} height={260} format={(v) => `${v} rooms`} />
        </ChartCard>

        <ChartCard title="Where bookings come from" subtitle="Share of reservations by channel">
          {sources.length ? <Donut segments={sources} centerValue={String(data.summary?.reservations ?? 0)} centerLabel="Bookings" /> : <EmptyState title="No channel data" />}
        </ChartCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Revenue by room type" subtitle="Total booked value in the period">
          {types.length ? <BarChart data={types} format={money0} horizontal tone="teal" /> : <EmptyState title="No room revenue in this window" />}
        </ChartCard>
        <ChartCard title="Payments by method" subtitle="Recorded against folios">
          {payments.length ? <BarChart data={payments} format={money0} horizontal tone="gold" /> : <EmptyState title="No payments recorded" />}
        </ChartCard>
      </div>

      <Panel title="By room type" subtitle="Bookings and revenue for each category" bodyClassName="p-2 md:p-3">
        <div className="pms-scroll overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-[12.5px]">
            <thead>
              <tr className="text-left">
                {['Room type', 'Bookings', 'Revenue'].map((h) => (
                  <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(data.byType ?? []).map((r: any) => (
                <tr key={r.name} className="border-t border-white/[0.05]">
                  <td className="px-3 py-2.5 text-white/80">{r.name}</td>
                  <td className="px-3 py-2.5 tabular-nums text-white/55">{r.bookings}</td>
                  <td className="px-3 py-2.5 tabular-nums text-white/75">{money0(r.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}

function dayLabel(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
