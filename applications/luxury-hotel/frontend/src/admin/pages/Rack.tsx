import { BedDouble } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { get } from '../api'
import { EmptyState, Panel } from '../ui'

export function RackPage() {
  const [data, setData] = useState<any>(null)
  useEffect(() => {
    get('/api/admin/rack').then(setData).catch(() => {})
  }, [])

  const nights = useMemo(() => {
    const set = new Set<string>()
    for (const n of data?.nights ?? []) set.add(String(n.night))
    return [...set].sort()
  }, [data])

  if (!data) return <div className="pms-card h-72 animate-pulse" />
  if (!data.rooms?.length) return <EmptyState icon={<BedDouble className="size-6" />} title="No rooms configured" hint="Add rooms in the property settings first." />

  const todayISO = new Date().toISOString().slice(0, 10)
  const byCell = new Map<string, any>()
  for (const n of data.nights) byCell.set(`${n.room_id}:${n.night}`, n)

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-white/40">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-glow/70 shadow-[0_0_8px_#4fd1c5]" /> Occupied</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-white/10" /> Free</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-negative/50" /> Out of order</span>
        <span className="ml-auto tabular-nums text-white/25">{nights.length} nights · {data.rooms.length} rooms</span>
      </div>

      <Panel title="Availability grid" subtitle="Fourteen nights per room, scoped to this property" bodyClassName="p-0">
        <div className="pms-scroll overflow-x-auto">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-[170px] border-b border-white/[0.07] bg-panel px-4 py-3 text-left text-[9.5px] uppercase tracking-[0.16em] text-white/30">Room</th>
                {nights.map((n) => {
                  const isToday = n === todayISO
                  const d = new Date(`${n}T12:00:00`)
                  return (
                    <th key={n} className={`min-w-[54px] border-b border-white/[0.07] px-1 py-2 text-center font-normal ${isToday ? 'bg-glow/[0.07]' : ''}`}>
                      <div className={`text-[10px] uppercase tracking-wider ${isToday ? 'text-glow' : 'text-white/30'}`}>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
                      <div className={`text-[11px] ${isToday ? 'text-glow' : 'text-white/50'}`}>{n.slice(8)}</div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {data.rooms.map((r: any) => (
                <tr key={r.id} className="group">
                  <td className="sticky left-0 z-10 border-b border-white/[0.04] bg-panel px-4 py-2.5 transition-colors group-hover:bg-panel-2">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-7 place-items-center rounded-md border border-white/10 bg-white/[0.04] font-mono text-[10.5px] text-white/70">{r.number}</span>
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] text-white/75">{r.room_type}</div>
                        <div className="text-[9.5px] uppercase tracking-wider text-white/25">{r.status?.replace(/_/g, ' ') ?? 'vacant'}</div>
                      </div>
                    </div>
                  </td>
                  {nights.map((n) => {
                    const cell = byCell.get(`${r.id}:${n}`)
                    const ooo = r.status === 'out_of_order'
                    return (
                      <td key={n} className={`border-b border-l border-white/[0.03] p-0.5 text-center align-middle ${n === todayISO ? 'bg-glow/[0.04]' : ''}`}>
                        {cell ? (
                          <div
                            title={`${cell.guest ?? 'Reserved'}${cell.reference ? ` · ${cell.reference}` : ''}`}
                            className="mx-0.5 truncate rounded-[4px] bg-gradient-to-r from-glow/25 to-glow-2/20 px-1 py-1.5 text-[9px] text-white/80 shadow-[inset_0_0_0_1px_rgb(79_209_197/0.25)]"
                          >
                            {(cell.guest ?? 'Booked').split(' ')[0]}
                          </div>
                        ) : (
                          <div className={`mx-0.5 rounded-[4px] py-1.5 ${ooo ? 'bg-negative/10' : 'bg-white/[0.015]'}`} />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
