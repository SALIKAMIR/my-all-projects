import { Building2, Plus, Tag, Users } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, patch, post } from '../api'
import { Badge, Button, Input, Panel, Segmented } from '../ui'

export function SettingsPage() {
  const [data, setData] = useState<any>(null)
  const [tab, setTab] = useState<'property' | 'rates' | 'team'>('property')
  const [form, setForm] = useState<any>({})
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', role: 'front_desk' })
  const [notice, setNotice] = useState('')

  const load = () =>
    get('/api/admin/settings')
      .then((d: any) => {
        setData(d)
        setForm(d.property)
      })
      .catch(() => {})

  useEffect(() => {
    load()
  }, [])

  if (!data) return <div className="pms-card h-80 animate-pulse" />

  const saveProp = async () => {
    await patch('/api/admin/settings/property', {
      name: form.name,
      taxRate: form.tax_rate,
      cityTax: form.city_tax_per_adult_night,
      checkInTime: form.check_in_time,
      checkOutTime: form.check_out_time,
      settings: form.settings_json ? JSON.parse(form.settings_json) : undefined,
    })
    setNotice('Property settings saved.')
    load()
  }

  const addStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await post('/api/admin/team', staffForm)
      setStaffForm({ name: '', email: '', password: '', role: 'front_desk' })
      setNotice('Team member added.')
      load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="settings-tab"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'property', label: 'Property' },
            { value: 'rates', label: 'Rate plans' },
            { value: 'team', label: 'Team' },
          ]}
        />
        {notice && <p role="status" className="rounded-lg border border-glow/20 bg-glow/[0.08] px-3 py-1.5 text-[11.5px] text-glow/90">{notice}</p>}
      </div>

      {tab === 'property' && (
        <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
          <Panel title="Property profile" subtitle="Name, taxes and the times guests are told">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Hotel name" value={form.name ?? ''} onChange={(e: any) => setForm({ ...form, name: e.target.value })} />
              <Input label="Tax rate" type="number" step="0.001" value={form.tax_rate ?? 0} onChange={(e: any) => setForm({ ...form, tax_rate: Number(e.target.value) })} />
              <Input label="City tax per adult night" type="number" step="0.01" value={form.city_tax_per_adult_night ?? 0} onChange={(e: any) => setForm({ ...form, city_tax_per_adult_night: Number(e.target.value) })} />
              <Input label="Currency" value={form.currency ?? 'CHF'} onChange={(e: any) => setForm({ ...form, currency: e.target.value })} />
              <Input label="Check-in time" type="time" value={(form.check_in_time ?? '').slice(0, 5)} onChange={(e: any) => setForm({ ...form, check_in_time: e.target.value })} />
              <Input label="Check-out time" type="time" value={(form.check_out_time ?? '').slice(0, 5)} onChange={(e: any) => setForm({ ...form, check_out_time: e.target.value })} />
            </div>
            <div className="mt-5 flex items-center gap-3">
              <Button onClick={saveProp}>Save changes</Button>
              <span className="text-[11px] text-white/25">Changes apply to new bookings immediately.</span>
            </div>
          </Panel>

          <Panel title="This property" subtitle="Identity used across the system">
            <div className="grid gap-4 text-[12.5px] text-white/60">
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <span className="grid size-9 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-glow/70"><Building2 className="size-4" /></span>
                <div>
                  <div className="text-white/85">{form.name ?? '—'}</div>
                  <div className="text-[10.5px] text-white/30">{form.city ?? 'Alpine property'} · {form.currency ?? 'CHF'}</div>
                </div>
              </div>
              <p className="leading-relaxed text-white/35">Rates, taxes and arrival times are enforced by the booking engine, not just displayed.</p>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'rates' && (
        <Panel title="Rate plans" subtitle="Modifiers applied on top of the base nightly rate" bodyClassName="p-2 md:p-3">
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Code', 'Name', 'Modifier', 'Minimum stay'].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data.ratePlans ?? []).map((r: any) => (
                  <tr key={r.code} className="border-t border-white/[0.05]">
                    <td className="px-3 py-3"><span className="rounded border border-glow/20 bg-glow/[0.08] px-1.5 py-0.5 font-mono text-[10.5px] text-glow/80">{r.code}</span></td>
                    <td className="px-3 py-3 text-white/80">{r.name}</td>
                    <td className="px-3 py-3 tabular-nums text-white/60">{Number(r.modifier) >= 0 ? '+' : ''}{r.modifier}</td>
                    <td className="px-3 py-3 text-white/50">{r.min_nights} night{r.min_nights === 1 ? '' : 's'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-2 px-2 text-[11px] text-white/25"><Tag className="size-3" /> Rate plans are defined with the property and used by the public booking flow.</div>
        </Panel>
      )}

      {tab === 'team' && (
        <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
          <Panel title="Team members" subtitle="Each role opens only the areas it needs" bodyClassName="p-2 md:p-3">
            <ul className="grid gap-1.5">
              {(data.staff ?? []).map((s: any) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3.5 py-3">
                  <span className="grid size-8 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-glow/15 to-glow-2/15 text-[10.5px] text-white/75">
                    {(s.name ?? 'S').split(' ').map((x: string) => x[0]).slice(0, 2).join('')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] text-white/85">{s.name}</div>
                    <div className="truncate text-[10.5px] text-white/30">{s.email}</div>
                  </div>
                  <Badge tone={s.role === 'owner' ? 'confirmed' : 'normal'}>{String(s.role).replace(/_/g, ' ')}</Badge>
                  <Badge tone={s.active ? 'clean' : 'cancelled'}>{s.active ? 'active' : 'inactive'}</Badge>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Invite staff" subtitle="Create a staff account">
            <form onSubmit={addStaff} className="grid gap-4">
              <Input label="Name" value={staffForm.name} onChange={(e: any) => setStaffForm({ ...staffForm, name: e.target.value })} required />
              <Input label="Email" type="email" value={staffForm.email} onChange={(e: any) => setStaffForm({ ...staffForm, email: e.target.value })} required />
              <Input label="Temporary password" type="password" value={staffForm.password} onChange={(e: any) => setStaffForm({ ...staffForm, password: e.target.value })} required hint="At least 10 characters." />
              <Input label="Role" value={staffForm.role} onChange={(e: any) => setStaffForm({ ...staffForm, role: e.target.value })} />
              <Button type="submit" icon={<Plus className="size-3.5" />}>Add team member</Button>
              <p className="flex items-center gap-1.5 text-[11px] text-white/25"><Users className="size-3" /> Roles include owner, manager, front desk, housekeeping and finance.</p>
            </form>
          </Panel>
        </div>
      )}
    </div>
  )
}
