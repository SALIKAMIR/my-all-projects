import { Brush, CheckCheck, ClipboardList, Play } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch } from '../api'
import { Badge, Button, EmptyState, Panel, Segmented } from '../ui'

const COLUMNS = [
  { key: 'pending', label: 'To clean', icon: ClipboardList, tone: 'gold' as const },
  { key: 'in_progress', label: 'In progress', icon: Brush, tone: 'teal' as const },
  { key: 'done', label: 'Awaiting inspection', icon: CheckCheck, tone: 'violet' as const },
  { key: 'inspected', label: 'Ready', icon: CheckCheck, tone: 'teal' as const },
]

export function HousekeepingPage() {
  const [data, setData] = useState<any>(null)
  const [status, setStatus] = useState('all')
  const load = () => get(`/api/admin/housekeeping?status=${status}`).then(setData).catch(() => {})
  useEffect(() => {
    load()
  }, [status])

  const update = async (id: string, next: string) => {
    await patch(`/api/admin/housekeeping/${id}`, { status: next })
    load()
  }

  if (!data) return <div className="pms-card h-72 animate-pulse" />
  const tasks: any[] = data.tasks ?? []
  const counts = COLUMNS.map((c) => ({ ...c, items: tasks.filter((t) => t.status === c.key) }))

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="housekeeping-filter"
          value={status}
          onChange={setStatus}
          options={['all', 'pending', 'in_progress', 'done', 'inspected'].map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
        />
        <div className="flex gap-2 text-[11px] text-white/35">
          <span>{tasks.length} task{tasks.length === 1 ? '' : 's'}</span>
          <span className="text-white/15">·</span>
          <span>{data.rooms?.length ?? 0} rooms on the board</span>
        </div>
      </div>

      {!tasks.length ? (
        <Panel title="Housekeeping" subtitle="Cleaning and inspection board"><EmptyState title="Nothing on the board" hint="Tasks appear as rooms turn over." /></Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          {counts.map((col) => (
            <section key={col.key} className="pms-card flex min-h-[220px] flex-col p-3">
              <header className="mb-3 flex items-center gap-2 px-1">
                <col.icon className={`size-3.5 ${col.tone === 'gold' ? 'text-gold' : col.tone === 'violet' ? 'text-glow-2' : 'text-glow'}`} />
                <h2 className="text-[11px] uppercase tracking-[0.16em] text-white/45">{col.label}</h2>
                <span className="ml-auto rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] tabular-nums text-white/40">{col.items.length}</span>
              </header>
              <div className="grid flex-1 content-start gap-2">
                {col.items.map((t) => (
                  <article key={t.id} className="pms-inset p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] text-white/50">Room {t.room_number ?? '—'}</div>
                        <div className="mt-0.5 text-[12.5px] text-white/85">{t.kind ?? 'Service'}</div>
                      </div>
                      <Badge tone={t.priority ?? 'normal'}>{t.priority ?? 'normal'}</Badge>
                    </div>
                    <div className="mt-1 text-[10.5px] text-white/30">{t.room_type ?? ''}</div>
                    <div className="mt-2.5 flex gap-1.5">
                      {t.status === 'pending' && <Button size="sm" variant="secondary" onClick={() => update(t.id, 'in_progress')} icon={<Play className="size-3" />}>Start</Button>}
                      {t.status === 'in_progress' && <Button size="sm" variant="secondary" onClick={() => update(t.id, 'done')}>Mark done</Button>}
                      {t.status === 'done' && <Button size="sm" onClick={() => update(t.id, 'inspected')}>Inspect</Button>}
                      {t.status === 'inspected' && <span className="text-[11px] text-positive/80">Room ready</span>}
                    </div>
                  </article>
                ))}
                {!col.items.length && <div className="grid flex-1 place-items-center py-8 text-[11px] text-white/20">Empty</div>}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
