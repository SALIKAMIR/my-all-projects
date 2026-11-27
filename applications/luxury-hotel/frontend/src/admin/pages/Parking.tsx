import { Car, CircleDollarSign, KeyRound, Plus, ShieldCheck, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { get, patch, post } from '../api'
import { Badge, Button, EmptyState, Input, Kpi, Panel } from '../ui'

type Bay = { id: string; code: string; level: string; zone: string | null; kind: string; status: string; rate_per_hour: number }
type Session = { id: string; bay_id: string; bay_code: string; reference: string; plate: string; guest_name: string | null; vehicle: string | null; arrived_at: string; departed_at: string | null; amount: number | null; status: string; rate_per_hour: number }

const BAY_TONE: Record<string, { border: string; bg: string; text: string; label: string }> = {
  free: { border: 'rgb(95 211 155 / 0.45)', bg: 'rgb(95 211 155 / 0.10)', text: '#9cf0c4', label: 'Free' },
  occupied: { border: 'rgb(90 169 255 / 0.5)', bg: 'rgb(90 169 255 / 0.13)', text: '#a8d0ff', label: 'Occupied' },
  reserved: { border: 'rgb(255 209 102 / 0.5)', bg: 'rgb(255 209 102 / 0.11)', text: '#ffe3a3', label: 'Reserved' },
  blocked: { border: 'rgb(255 143 107 / 0.5)', bg: 'rgb(255 143 107 / 0.12)', text: '#ffb49e', label: 'Blocked' },
}

const chf2 = (n: number | null) => new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 2 }).format(Number(n ?? 0))
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—')
const kindLabel = (kind: string) => (kind === 'ev' ? 'EV' : kind === 'coach' ? 'Coach' : kind === 'valet' ? 'Valet' : 'Car')

export function ParkingPage() {
  const [data, setData] = useState<any>(null)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ plate: '', guestName: '', vehicle: '' })

  const load = () =>
    get('/api/admin/parking')
      .then(setData)
      .catch((err: any) => setNotice(err.message))

  useEffect(() => {
    load()
  }, [])

  const bays: Bay[] = data?.bays ?? []
  const sessions: Session[] = data?.sessions ?? []
  const summary = data?.summary ?? { bays: 0, free: 0, occupied: 0, reserved: 0, blocked: 0, ev: 0, activeVehicles: 0, revenueToday: 0 }

  const selected = bays.find((b) => b.id === selectedId) ?? null
  const activeSession = selected ? sessions.find((s) => s.bay_id === selected.id && s.status === 'active') ?? null : null

  const levels = useMemo(() => {
    const map = new Map<string, Bay[]>()
    bays.forEach((b) => map.set(b.level, [...(map.get(b.level) ?? []), b]))
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [bays])

  const act = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn()
      setNotice(message)
      await load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const checkIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    await act(() => post('/api/admin/parking/sessions', { bayId: selected.id, ...form }), `${form.plate.toUpperCase()} checked into ${selected.code}.`)
    setForm({ plate: '', guestName: '', vehicle: '' })
  }

  const checkOut = async (session: Session) => {
    try {
      const result: any = await patch(`/api/admin/parking/sessions/${session.id}`, { status: 'closed' })
      setNotice(`${session.plate} checked out of ${session.bay_code} · ${result.hours} h · ${chf2(result.amount)} charged.`)
      await load()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const setBayStatus = (bay: Bay, status: string) => act(() => patch(`/api/admin/parking/bays/${bay.id}`, { status }), `${bay.code} marked ${status}.`)

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-2 text-[12px] text-white/55">
          <span className="grid size-9 place-items-center rounded-xl border border-azure/25 bg-azure/10 text-azure"><Car className="size-4" /></span>
          Underground valet and self-park <span className="text-white/25">·</span> <span className="text-[11px] text-white/30">20 bays across two levels</span>
        </span>
        <Badge tone="live" className="ml-auto">forecourt open</Badge>
      </div>

      {notice && <p role="status" className="rounded-xl border border-glow/25 bg-glow/[0.08] px-4 py-2.5 text-[12px] text-glow/90">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Bays" value={summary.bays} hint={`${summary.ev} with chargers`} tone="azure" icon={<Car className="size-4" />} />
        <Kpi label="Free" value={summary.free} hint="Available now" tone="teal" icon={<KeyRound className="size-4" />} />
        <Kpi label="Occupied" value={summary.occupied} hint={`${summary.activeVehicles} vehicles on site`} tone="coral" icon={<ShieldCheck className="size-4" />} />
        <Kpi label="Reserved / blocked" value={`${summary.reserved} / ${summary.blocked}`} hint="Held or out of service" tone="citrus" />
        <Kpi label="Charged today" value={chf2(summary.revenueToday)} hint="Closed parking sessions" tone="gold" icon={<CircleDollarSign className="size-4" />} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Level map" subtitle="Tap a bay to check a vehicle in, out or take it out of service" action={<Badge tone="occupied">{summary.occupied}/{summary.bays}</Badge>}>
          <div className="grid gap-5">
            {levels.map(([level, levelBays]) => (
              <div key={level} className="pms-floor rounded-2xl border border-white/[0.07] p-3.5 sm:p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/40">Level {level}</p>
                  <p className="text-[10.5px] text-white/30">{levelBays.filter((b) => b.status === 'free').length} free of {levelBays.length}</p>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {levelBays.map((bay) => {
                    const tone = BAY_TONE[bay.status] ?? BAY_TONE.free
                    const session = sessions.find((s) => s.bay_id === bay.id && s.status === 'active')
                    const active = selectedId === bay.id
                    return (
                      <button
                        key={bay.id}
                        type="button"
                        onClick={() => setSelectedId(bay.id)}
                        className="relative grid min-h-[74px] place-content-center gap-0.5 rounded-lg border px-1.5 py-2 text-center transition hover:-translate-y-0.5 focus:outline-none"
                        style={{ borderColor: tone.border, background: active ? `linear-gradient(160deg, ${tone.bg}, rgb(8 11 19 / 0.9))` : 'rgb(8 11 19 / 0.55)', boxShadow: active ? `0 0 0 1.5px ${tone.border}, 0 0 22px ${tone.bg}` : undefined }}
                        aria-pressed={active}
                      >
                        <span className="text-[9px] uppercase tracking-[0.14em] text-white/35">{bay.code}</span>
                        <span className="text-[11.5px] font-medium" style={{ color: tone.text }}>{session?.plate ?? tone.label}</span>
                        <span className="inline-flex items-center justify-center gap-1 text-[8.5px] uppercase tracking-wider text-white/30">
                          {bay.kind === 'ev' ? <Zap className="size-2.5" /> : <Car className="size-2.5" />} {kindLabel(bay.kind)}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-3 flex items-center gap-2 text-[8.5px] uppercase tracking-[0.22em] text-white/20">
                  <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.18)_0_14px,transparent_14px_28px)]" />
                  drive lane · one way
                  <span className="h-px flex-1 bg-[repeating-linear-gradient(90deg,rgb(255_255_255/0.18)_0_14px,transparent_14px_28px)]" />
                </div>
              </div>
            ))}
            {!levels.length && <EmptyState title="No bays configured" hint="Parking bays will appear after the first migration." />}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-white/45">
            {Object.entries(BAY_TONE).map(([key, tone]) => (
              <span key={key} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: tone.border, boxShadow: `0 0 8px ${tone.border}` }} /> {tone.label}</span>
            ))}
          </div>
        </Panel>

        <Panel
          title={selected ? `Bay ${selected.code}` : 'Bay control'}
          subtitle={selected ? `Level ${selected.level} · ${selected.zone ?? 'Car park'} · ${chf2(selected.rate_per_hour)}/hour` : 'Pick a bay on the map'}
          action={selected && <Badge tone={selected.status}>{selected.status}</Badge>}
        >
          {!selected ? (
            <EmptyState icon={<Car className="size-6" />} title="No bay selected" hint="Select a bay to check a vehicle in or out." />
          ) : activeSession ? (
            <div className="grid gap-4">
              <div className="pms-inset grid gap-2 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[13px] text-white">{activeSession.plate}</span>
                  <Badge tone="active">parked</Badge>
                </div>
                <p className="text-[12px] text-white/60">{activeSession.vehicle ?? 'Vehicle'} · {activeSession.guest_name ?? 'Guest'}</p>
                <p className="text-[11px] text-white/35">Arrived {time(activeSession.arrived_at)} · {activeSession.reference}</p>
                <p className="text-[11px] text-white/35">Rate {chf2(activeSession.rate_per_hour)}/hour · charged on exit</p>
              </div>
              <Button onClick={() => checkOut(activeSession)} icon={<CircleDollarSign className="size-3.5" />}>Check out & charge</Button>
              <p className="text-[10.5px] leading-relaxed text-white/25">The charge is calculated server-side from the arrival time, rounded up to the next hour with a one-hour minimum.</p>
            </div>
          ) : selected.status === 'blocked' ? (
            <div className="grid gap-4">
              <p className="text-[12px] leading-relaxed text-white/50">This bay is out of service. Release it when maintenance is finished.</p>
              <Button variant="secondary" onClick={() => setBayStatus(selected, 'free')}>Release bay</Button>
            </div>
          ) : (
            <div className="grid gap-4">
              <form onSubmit={checkIn} className="grid gap-3">
                <Input label="Registration" value={form.plate} onChange={(e: any) => setForm({ ...form, plate: e.target.value })} placeholder="VS 123 456" required />
                <Input label="Guest" value={form.guestName} onChange={(e: any) => setForm({ ...form, guestName: e.target.value })} placeholder="Name on the folio" />
                <Input label="Vehicle" value={form.vehicle} onChange={(e: any) => setForm({ ...form, vehicle: e.target.value })} placeholder="Make and model" />
                <Button type="submit" icon={<Plus className="size-3.5" />} disabled={!form.plate.trim()}>Check in vehicle</Button>
              </form>
              <div className="flex gap-1.5 border-t border-white/[0.06] pt-3">
                {selected.status !== 'reserved' && <Button size="sm" variant="ghost" onClick={() => setBayStatus(selected, 'reserved')}>Hold bay</Button>}
                <Button size="sm" variant="ghost" className="text-negative/70 hover:text-negative" onClick={() => setBayStatus(selected, 'blocked')}>Block</Button>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Movements" subtitle="Active vehicles and today's closed sessions" bodyClassName="p-2 md:p-3">
        {sessions.length ? (
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Bay', 'Plate', 'Guest', 'Vehicle', 'In', 'Out', 'Amount', 'Status'].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-t border-white/[0.05] text-white/60">
                    <td className="px-3 py-3 text-white/80">{s.bay_code}</td>
                    <td className="px-3 py-3 font-mono text-[11.5px]">{s.plate}</td>
                    <td className="px-3 py-3">{s.guest_name ?? '—'}</td>
                    <td className="px-3 py-3 text-white/40">{s.vehicle ?? '—'}</td>
                    <td className="px-3 py-3 tabular-nums">{time(s.arrived_at)}</td>
                    <td className="px-3 py-3 tabular-nums">{time(s.departed_at)}</td>
                    <td className="px-3 py-3 tabular-nums text-gold/80">{s.amount == null ? '—' : chf2(s.amount)}</td>
                    <td className="px-3 py-3"><Badge tone={s.status}>{s.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No movements today" hint="Checks-in and checks-out will be listed here." />
        )}
      </Panel>
    </div>
  )
}
