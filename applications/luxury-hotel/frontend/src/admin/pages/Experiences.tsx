import { Compass, MapPin, Users } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch } from '../api'
import { Badge, Button, EmptyState, Panel, Toolbar } from '../ui'

export function ExperiencesPage() {
  const [data, setData] = useState<any>(null)
  const [filter, setFilter] = useState<'upcoming' | 'all'>('upcoming')
  const load = () => get('/api/admin/experiences').then(setData).catch(() => {})
  useEffect(() => {
    load()
  }, [])

  const update = async (id: string, status: string) => {
    await patch(`/api/admin/experiences/${id}`, { status })
    load()
  }

  if (!data) return <div className="pms-card h-72 animate-pulse" />
  const rows: any[] = (data.bookings ?? []).filter((b: any) => (filter === 'all' ? true : b.status !== 'completed' && b.status !== 'cancelled'))

  return (
    <div className="grid gap-5">
      <Toolbar className="mb-0">
        <div className="inline-flex gap-1 rounded-xl border border-white/[0.07] bg-void/50 p-1">
          {(['upcoming', 'all'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-lg px-3 py-1.5 text-[11.5px] capitalize transition ${filter === f ? 'bg-white/[0.07] text-white' : 'text-white/40 hover:text-white/70'}`}>{f}</button>
          ))}
        </div>
        <span className="ml-auto text-[11px] text-white/30">{rows.length} booking{rows.length === 1 ? '' : 's'}</span>
      </Toolbar>

      {rows.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((b: any) => (
            <article key={b.id} className="pms-card pms-card-hover relative overflow-hidden p-5">
              <span className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full bg-glow/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-glow/70">
                  <Compass className="size-4" />
                </div>
                <Badge>{b.status}</Badge>
              </div>
              <h3 className="relative mt-4 font-display text-[19px] capitalize text-white">{String(b.experience_id ?? 'Experience').replace(/-/g, ' ')}</h3>
              <p className="mt-1 font-mono text-[10.5px] text-glow/60">{b.reference}</p>
              <div className="relative mt-4 grid gap-1.5 text-[11.5px] text-white/45">
                <span className="inline-flex items-center gap-1.5"><Users className="size-3" /> {b.guest_name ?? 'Guest'} · {b.guests} guest{Number(b.guests) === 1 ? '' : 's'}</span>
                <span className="inline-flex items-center gap-1.5"><MapPin className="size-3" /> {b.date ?? 'Date to confirm'}</span>
              </div>
              <div className="relative mt-4 flex gap-1.5 border-t border-white/[0.06] pt-3">
                {b.status !== 'completed' && b.status !== 'cancelled' && <Button size="sm" variant="secondary" onClick={() => update(b.id, 'completed')}>Complete</Button>}
                {b.status !== 'cancelled' && <Button size="sm" variant="ghost" className="text-negative/70 hover:text-negative" onClick={() => update(b.id, 'cancelled')}>Cancel</Button>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Panel title="Experiences" subtitle="Guided outings booked by guests">
          <EmptyState icon={<Compass className="size-6" />} title="No bookings in this view" hint="Switch to “all” to see completed and cancelled outings." />
        </Panel>
      )}
    </div>
  )
}
