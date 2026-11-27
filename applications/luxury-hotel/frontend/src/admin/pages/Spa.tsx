import { Clock, Leaf } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch } from '../api'
import { Badge, Button, EmptyState, Input, Panel, Toolbar } from '../ui'

export function SpaPage() {
  const [date, setDate] = useState(today())
  const [data, setData] = useState<any>(null)
  const load = () => get(`/api/admin/spa?date=${date}`).then(setData).catch(() => {})
  useEffect(() => {
    load()
  }, [date])

  const update = async (id: string, status: string) => {
    await patch(`/api/admin/spa/${id}`, { status })
    load()
  }

  if (!data) return <div className="pms-card h-72 animate-pulse" />
  const rows: any[] = (data.appointments ?? []).slice().sort((a: any, b: any) => String(a.time).localeCompare(String(b.time)))

  return (
    <div className="grid gap-5">
      <Toolbar className="mb-0">
        <Input label="Treatment date" type="date" value={date} onChange={(e: any) => setDate(e.target.value)} className="w-auto" />
        <div className="ml-auto flex gap-4 text-[11px] text-white/35">
          <span><span className="text-white/75">{rows.length}</span> appointments</span>
          <span className="text-white/15">·</span>
          <span><span className="text-white/75">{rows.filter((r) => r.status === 'scheduled').length}</span> upcoming</span>
        </div>
      </Toolbar>

      <Panel title="Treatment schedule" subtitle="Therapists and rooms for the chosen day" bodyClassName="p-2 md:p-3">
        {rows.length ? (
          <ul className="grid gap-1.5">
            {rows.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3.5 py-3 transition hover:border-white/[0.12]">
                <div className="flex w-16 shrink-0 items-center gap-1.5 text-[12px] tabular-nums text-white/60">
                  <Clock className="size-3 text-white/25" />
                  {String(a.time).slice(0, 5)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] text-white/85">{a.treatment_name ?? 'Treatment'}</div>
                  <div className="truncate text-[10.5px] text-white/30">{a.guest_name ?? 'Guest'} · {a.therapist_name ?? 'Therapist to assign'} · {a.reference}</div>
                </div>
                <Badge>{a.status}</Badge>
                <div className="flex gap-1.5">
                  {a.status !== 'completed' && a.status !== 'cancelled' && <Button size="sm" variant="secondary" onClick={() => update(a.id, 'completed')}>Complete</Button>}
                  {a.status !== 'cancelled' && <Button size="sm" variant="ghost" className="text-negative/70 hover:text-negative" onClick={() => update(a.id, 'cancelled')}>Cancel</Button>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Leaf className="size-6" />} title="The treatment rooms are quiet" hint="Bookings made on the public spa page will show up here." />
        )}
      </Panel>
    </div>
  )
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
