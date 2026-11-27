import { Plus, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch, post } from '../api'
import { Badge, Button, EmptyState, Input, Panel, Select, Textarea } from '../ui'

export function MaintenancePage() {
  const [data, setData] = useState<any>(null)
  const [form, setForm] = useState({ title: '', description: '', priority: 'normal', roomId: '', blockRoom: false })
  const [error, setError] = useState('')
  const load = () => get('/api/admin/maintenance').then(setData).catch(() => {})
  useEffect(() => {
    load()
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await post('/api/admin/maintenance', form)
      setForm({ title: '', description: '', priority: 'normal', roomId: '', blockRoom: false })
      load()
    } catch (err: any) {
      setError(err.message)
    }
  }
  const update = async (id: string, status: string) => {
    await patch(`/api/admin/maintenance/${id}`, { status })
    load()
  }

  if (!data) return <div className="pms-card h-72 animate-pulse" />
  const requests: any[] = data.requests ?? []
  const open = requests.filter((r) => r.status !== 'resolved')

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
      <Panel title="New request" subtitle="Log a repair against a room">
        <form onSubmit={submit} className="grid gap-4">
          <Input label="What needs fixing?" value={form.title} onChange={(e: any) => setForm({ ...form, title: e.target.value })} required placeholder="Bathroom tap dripping" />
          <Textarea label="Details" value={form.description} onChange={(e: any) => setForm({ ...form, description: e.target.value })} placeholder="Anything the engineer should know" />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Priority" value={form.priority} onChange={(e: any) => setForm({ ...form, priority: e.target.value })}>
              {['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
            <Input label="Room ID" value={form.roomId} onChange={(e: any) => setForm({ ...form, roomId: e.target.value })} placeholder="Optional" />
          </div>
          <label className="flex items-center gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-[12px] text-white/65">
            <input type="checkbox" checked={form.blockRoom} onChange={(e) => setForm({ ...form, blockRoom: e.target.checked })} className="size-3.5 accent-[#4fd1c5]" />
            Take the room out of order while work is open
          </label>
          {error && <p className="text-[12px] text-negative">{error}</p>}
          <Button type="submit" icon={<Plus className="size-3.5" />}>Create request</Button>
        </form>
      </Panel>

      <Panel title="Open work" subtitle={`${open.length} request${open.length === 1 ? '' : 's'} needing attention`} bodyClassName="p-3">
        {requests.length ? (
          <ul className="grid gap-2">
            {requests.map((r) => (
              <li key={r.id} className="group rounded-xl border border-white/[0.06] bg-white/[0.015] p-3.5 transition hover:border-white/[0.12]">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-white/40"><Wrench className="size-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[13px] text-white/90">{r.title}</h3>
                      <Badge tone={r.priority}>{r.priority}</Badge>
                      <Badge>{r.status}</Badge>
                    </div>
                    {r.description && <p className="mt-1 text-[11.5px] leading-relaxed text-white/35">{r.description}</p>}
                    <div className="mt-1.5 text-[10.5px] uppercase tracking-wider text-white/25">{r.room_number ? `Room ${r.room_number}` : 'No room linked'}</div>
                  </div>
                  <div className="flex gap-1.5">
                    {r.status === 'open' && <Button size="sm" variant="secondary" onClick={() => update(r.id, 'in_progress')}>Start</Button>}
                    {r.status !== 'resolved' && <Button size="sm" onClick={() => update(r.id, 'resolved')}>Resolve</Button>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Wrench className="size-6" />} title="Nothing broken" hint="New requests will appear here with their priority and room." />
        )}
      </Panel>
    </div>
  )
}
