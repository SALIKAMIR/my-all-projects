import { CalendarClock, Plus, Trash2, UserCog, Users } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch, post, del } from '../api'
import { ChartCard, Donut } from '../charts'
import { Badge, Button, EmptyState, Input, Kpi, Panel, Select } from '../ui'

type Member = { id: string; name: string; email: string; role: string; department: string | null; active: number; last_login_at: string | null }
type Shift = { id: string; staff_id: string; staff_name: string; role: string; starts_at: string; ends_at: string; department: string | null }

const DEPARTMENTS = ['Front of house', 'Housekeeping', 'Kitchen', 'Restaurant', 'Spa', 'Maintenance', 'Finance', 'Management']

export function TeamPage() {
  const [staff, setStaff] = useState<Member[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [summary, setSummary] = useState<{ onShiftToday: number; departments: { department: string; count: number }[] }>({ onShiftToday: 0, departments: [] })
  const [form, setForm] = useState({ staffId: '', startsAt: '', endsAt: '', department: 'Front of house' })
  const [notice, setNotice] = useState('')
  const [loaded, setLoaded] = useState(false)

  const load = () =>
    get('/api/admin/team')
      .then((d: any) => {
        setStaff(d.staff ?? [])
        setShifts(d.shifts ?? [])
        setSummary({ onShiftToday: d.onShiftToday ?? 0, departments: d.departments ?? [] })
        setForm((f) => ({ ...f, staffId: f.staffId || d.staff?.[0]?.id || '' }))
      })
      .catch((err: any) => setNotice(err.message))
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const active = staff.filter((s) => s.active).length
  const palette = ['#4fd1c5', '#8b7bff', '#d9b678', '#5fd39b', '#ff7a6b', '#7fb2ff']

  const toggle = async (m: Member) => {
    try {
      await patch(`/api/admin/settings/team/${m.id}`, { active: !m.active })
      setNotice(m.active ? `${m.name} deactivated.` : `${m.name} reactivated.`)
      load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const addShift = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await post('/api/admin/team/shifts', form)
      setNotice('Shift added to the rota.')
      setForm({ ...form, startsAt: '', endsAt: '' })
      load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const removeShift = async (id: string) => {
    await del(`/api/admin/team/shifts/${id}`)
    load()
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Team" value={staff.length} hint={`${active} active accounts`} icon={<Users className="size-4" />} />
        <Kpi label="On shift today" value={summary.onShiftToday} hint="Across every department" tone="violet" icon={<CalendarClock className="size-4" />} />
        <Kpi label="Departments" value={summary.departments.length} hint="Staffed functions" tone="gold" icon={<UserCog className="size-4" />} />
        <Kpi label="Upcoming shifts" value={shifts.length} hint="Next fourteen days" />
      </div>

      {notice && <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>}

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Staff directory" subtitle="Roles decide which parts of the workspace open" bodyClassName="p-2 md:p-3">
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Name', 'Role', 'Department', 'Last sign-in', 'Status', ''].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {staff.map((m) => (
                  <tr key={m.id} className="border-t border-white/[0.05]">
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-glow/15 to-glow-2/15 text-[10.5px] text-white/75">
                          {m.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-white/85">{m.name}</div>
                          <div className="truncate text-[10px] text-white/30">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 capitalize text-white/55">{m.role.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-3 text-white/50">{m.department ?? '—'}</td>
                    <td className="px-3 py-3 text-white/40">{m.last_login_at ? m.last_login_at.slice(0, 10) : 'never'}</td>
                    <td className="px-3 py-3"><Badge tone={m.active ? 'clean' : 'cancelled'}>{m.active ? 'active' : 'inactive'}</Badge></td>
                    <td className="px-3 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => toggle(m)}>{m.active ? 'Deactivate' : 'Activate'}</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!staff.length && loaded && <EmptyState title="No staff accounts" hint="Invite the team from Settings → Team." />}
        </Panel>

        <ChartCard title="Headcount by department" subtitle="Active accounts">
          {summary.departments.length ? (
            <Donut
              segments={summary.departments.map((d, i) => ({ label: d.department, value: Number(d.count), color: palette[i % palette.length] }))}
              centerValue={String(active)}
              centerLabel="People"
            />
          ) : (
            <EmptyState title="No departments yet" />
          )}
        </ChartCard>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Panel title="Rota" subtitle="Upcoming shifts for the next fortnight" bodyClassName="p-2 md:p-3">
          {shifts.length ? (
            <ul className="grid gap-1.5">
              {shifts.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3.5 py-2.5">
                  <span className="grid size-8 place-items-center rounded-lg border border-glow/20 bg-glow/[0.08] text-glow">
                    <CalendarClock className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] text-white/85">{s.staff_name}</div>
                    <div className="text-[10.5px] text-white/35">{s.department ?? s.role}</div>
                  </div>
                  <span className="text-[11px] tabular-nums text-white/55">
                    {s.starts_at.slice(5, 16).replace('T', ' · ')} → {s.ends_at.slice(11, 16)}
                  </span>
                  <button type="button" onClick={() => removeShift(s.id)} aria-label={`Remove shift for ${s.staff_name}`} className="grid size-7 place-items-center rounded-lg text-white/25 transition hover:bg-negative/10 hover:text-negative">
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No shifts scheduled" hint="Add the first shift with the form beside the rota." />
          )}
        </Panel>

        <Panel title="Add a shift" subtitle="Assign a staff member to the rota">
          <form onSubmit={addShift} className="grid gap-4">
            <Select label="Staff member" value={form.staffId} onChange={(e: any) => setForm({ ...form, staffId: e.target.value })} required>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
            <Select label="Department" value={form.department} onChange={(e: any) => setForm({ ...form, department: e.target.value })}>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
            <Input label="Starts" type="datetime-local" value={form.startsAt} onChange={(e: any) => setForm({ ...form, startsAt: e.target.value })} required />
            <Input label="Ends" type="datetime-local" value={form.endsAt} onChange={(e: any) => setForm({ ...form, endsAt: e.target.value })} required />
            <Button type="submit" icon={<Plus className="size-3.5" />} disabled={!form.staffId || !form.startsAt || !form.endsAt}>Add shift</Button>
          </form>
        </Panel>
      </div>
    </div>
  )
}
