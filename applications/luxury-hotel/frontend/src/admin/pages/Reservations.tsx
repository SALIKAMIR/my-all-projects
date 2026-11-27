import { CalendarPlus, Check, Filter, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ROOMS } from '@shared/content'
import { get, patch, post } from '../api'
import { Badge, Button, Drawer, EmptyState, Input, KeyValue, Panel, Segmented, Select, Toolbar } from '../ui'

const STATUSES = ['all', 'pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'] as const
type Status = (typeof STATUSES)[number]

export function ReservationsPage() {
  const [rows, setRows] = useState<any[]>([])
  const [status, setStatus] = useState<Status>('all')
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [showWalkIn, setShowWalkIn] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [form, setForm] = useState<any>({
    roomSlug: ROOMS[0]?.slug ?? 'deluxe-valley-room',
    checkIn: today(),
    checkOut: tomorrow(),
    adults: 2,
    children: 0,
    rateCode: 'FLEX',
    name: '',
    email: '',
  })
  const [error, setError] = useState('')

  const load = () => get(`/api/admin/reservations?status=${status}`).then((d: any) => setRows(d.rows ?? [])).catch(() => {})
  useEffect(() => {
    load()
  }, [status])

  const openDetail = (id: string) => get(`/api/admin/reservations/${id}`).then(setDetail)

  const changeStatus = async (id: string, next: string) => {
    setBusy(id)
    try {
      await patch(`/api/admin/reservations/${id}/status`, { status: next })
      await load()
      if (detail?.reservation?.id === id) openDetail(id)
    } finally {
      setBusy(null)
    }
  }

  const walkIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await post('/api/admin/reservations', form)
      setShowWalkIn(false)
      setForm({ ...form, name: '', email: '' })
      load()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const visible = rows.filter((r) => {
    if (!query.trim()) return true
    const hay = `${r.reference} ${r.guest} ${r.room_type ?? ''} ${r.email ?? ''}`.toLowerCase()
    return hay.includes(query.toLowerCase())
  })

  const res = detail?.reservation
  const detailRooms = detail?.rooms ?? detail?.reservation_rooms ?? []

  return (
    <div className="grid gap-5">
      <Toolbar className="mb-0">
        <Segmented label="reservation-status" value={status} onChange={(v) => setStatus(v)} options={STATUSES.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))} />
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-white/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a reference or guest"
            className="w-full rounded-lg border border-white/10 bg-void/50 py-2 pl-9 pr-3 text-[12px] text-white placeholder:text-white/25 focus:border-glow/40 focus:outline-none"
          />
        </div>
        <Button onClick={() => setShowWalkIn(true)} icon={<CalendarPlus className="size-3.5" />}>Walk-in</Button>
      </Toolbar>

      <Panel title="Reservations" subtitle={`${visible.length} record${visible.length === 1 ? '' : 's'} ${status === 'all' ? 'in total' : `marked ${status.replace(/_/g, ' ')}`}`} bodyClassName="p-2 md:p-3">
        {visible.length ? (
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Reference', 'Guest', 'Room', 'Arrival', 'Departure', 'Status', 'Total', ''].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="group border-t border-white/[0.05] transition-colors hover:bg-white/[0.03]">
                    <td className="px-3 py-3">
                      <button type="button" onClick={() => openDetail(r.id)} className="font-mono text-[11.5px] text-glow/85 hover:text-glow">{r.reference}</button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-[10px] text-white/60">{initials(r.guest)}</span>
                        <span className="text-white/85">{r.guest ?? '—'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-white/55">
                      <div className="text-white/75">{r.room_type ?? 'Unassigned'}</div>
                      <div className="text-[10.5px] text-white/30">{r.room_number ? `Room ${r.room_number}` : 'No room yet'}</div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-white/60">{shortDate(r.check_in)}</td>
                    <td className="px-3 py-3 tabular-nums text-white/60">{shortDate(r.check_out)}</td>
                    <td className="px-3 py-3"><Badge>{r.status}</Badge></td>
                    <td className="px-3 py-3 tabular-nums text-white/75">{money(r.total, r.currency)}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        {r.status === 'confirmed' && <Button size="sm" variant="success" disabled={busy === r.id} onClick={() => changeStatus(r.id, 'checked_in')} icon={<Check className="size-3" />}>In</Button>}
                        {r.status === 'checked_in' && <Button size="sm" variant="secondary" disabled={busy === r.id} onClick={() => changeStatus(r.id, 'checked_out')}>Out</Button>}
                        {['pending', 'confirmed'].includes(r.status) && <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => changeStatus(r.id, 'cancelled')} icon={<X className="size-3" />}>Cancel</Button>}
                        <Button size="sm" variant="ghost" onClick={() => openDetail(r.id)}>Open</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Filter className="size-6" />} title="No reservations in this view" hint="Change the filter or create a walk-in booking." action={<Button onClick={() => setShowWalkIn(true)}>New walk-in</Button>} />
        )}
      </Panel>

      <Drawer
        open={showWalkIn}
        onClose={() => setShowWalkIn(false)}
        title="Walk-in booking"
        subtitle="Take a booking at the desk. Availability and pricing are checked by the server."
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-white/30">The room is held only when the booking succeeds.</span>
            <Button type="submit" form="walk-in-form">Create booking</Button>
          </div>
        }
      >
        <form id="walk-in-form" onSubmit={walkIn} className="grid gap-4">
          <Select label="Room type" value={form.roomSlug} onChange={(e: any) => setForm({ ...form, roomSlug: e.target.value })}>
            {ROOMS.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
          </Select>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Arrival" type="date" value={form.checkIn} onChange={(e: any) => setForm({ ...form, checkIn: e.target.value })} required />
            <Input label="Departure" type="date" value={form.checkOut} onChange={(e: any) => setForm({ ...form, checkOut: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="Adults" type="number" min={1} max={6} value={form.adults} onChange={(e: any) => setForm({ ...form, adults: Number(e.target.value) })} />
            <Input label="Children" type="number" min={0} max={4} value={form.children} onChange={(e: any) => setForm({ ...form, children: Number(e.target.value) })} />
          </div>
          <div className="grid gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <Input label="Guest name" value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} required placeholder="First and last name" />
            <Input label="Email" type="email" value={form.email} onChange={(e: any) => setForm({ ...form, email: e.target.value })} required placeholder="guest@example.com" />
          </div>
          <Select label="Rate plan" value={form.rateCode} onChange={(e: any) => setForm({ ...form, rateCode: e.target.value })}>
            {['FLEX', 'NONREF', 'PACKAGE'].map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
          {error && <p role="alert" className="rounded-lg border border-negative/25 bg-negative/10 px-3 py-2 text-[12px] text-negative">{error}</p>}
        </form>
      </Drawer>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title={res?.reference ?? 'Reservation'} subtitle={res ? `${res.status.replace(/_/g, ' ')} · ${shortDate(res.check_in)} → ${shortDate(res.check_out)}` : undefined}>
        {res && (
          <div className="grid gap-6">
            <div className="flex flex-wrap gap-2">
              <Badge>{res.status}</Badge>
              {res.source && <Badge tone="normal">{res.source}</Badge>}
              {res.rate_code && <Badge tone="scheduled">{res.rate_code}</Badge>}
            </div>
            <KeyValue
              items={[
                { label: 'Guest', value: detail?.guest ? `${detail.guest.first_name} ${detail.guest.last_name}` : res.guest_name ?? '—' },
                { label: 'Email', value: detail?.guest?.email ?? res.email ?? '—' },
                { label: 'Phone', value: detail?.guest?.phone ?? '—' },
                { label: 'Arrival', value: shortDate(res.check_in) },
                { label: 'Departure', value: shortDate(res.check_out) },
                { label: 'Adults / children', value: `${res.adults ?? '—'} / ${res.children ?? 0}` },
                { label: 'Total', value: money(res.total, res.currency) },
                { label: 'Balance', value: money(res.balance_due ?? 0, res.currency) },
              ]}
            />
            {Array.isArray(detailRooms) && detailRooms.length > 0 && (
              <div>
                <h3 className="mb-2 text-[10px] uppercase tracking-[0.18em] text-white/35">Rooms</h3>
                <ul className="grid gap-2">
                  {detailRooms.map((rr: any, i: number) => (
                    <li key={rr.id ?? i} className="pms-inset px-3 py-2.5 text-[12.5px] text-white/70">
                      {rr.room_type ?? rr.room_type_name ?? 'Room'} {rr.room_number ? `· ${rr.room_number}` : ''} · {rr.nights ?? '—'} nights · {money(rr.line_total, res.currency)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {res.status === 'pending' && <Button onClick={() => changeStatus(res.id, 'confirmed')}>Confirm booking</Button>}
              {res.status === 'confirmed' && <Button variant="success" onClick={() => changeStatus(res.id, 'checked_in')}>Check in</Button>}
              {res.status === 'checked_in' && <Button onClick={() => changeStatus(res.id, 'checked_out')}>Check out</Button>}
              {['pending', 'confirmed'].includes(res.status) && <Button variant="danger" onClick={() => changeStatus(res.id, 'cancelled')}>Cancel</Button>}
            </div>
            <details className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <summary className="cursor-pointer text-[11px] uppercase tracking-[0.14em] text-white/35">Raw record</summary>
              <pre className="mt-3 max-h-72 overflow-auto text-[10.5px] leading-relaxed text-white/45">{JSON.stringify(detail, null, 2)}</pre>
            </details>
          </div>
        )}
      </Drawer>
    </div>
  )
}

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function tomorrow() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function shortDate(iso?: string) {
  if (!iso) return '—'
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
function money(value: any, currency = 'CHF') {
  return new Intl.NumberFormat('en-CH', { style: 'currency', currency: currency || 'CHF', maximumFractionDigits: 2 }).format(Number(value) || 0)
}
function initials(name?: string) {
  return (name ?? 'Guest').split(' ').map((s) => s[0]).slice(0, 2).join('')
}
