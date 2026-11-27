import { Mail, Phone, Search, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get } from '../api'
import { Badge, Button, Drawer, EmptyState, KeyValue, Panel, Toolbar } from '../ui'

const money = (value: any) =>
  new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 0 }).format(Number(value) || 0)

export function GuestsPage() {
  const [guests, setGuests] = useState<any[]>([])
  const [q, setQ] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [loaded, setLoaded] = useState(false)

  const load = () =>
    get(`/api/admin/guests?q=${encodeURIComponent(q)}`)
      .then((d: any) => setGuests(d.guests ?? []))
      .catch(() => {})
      .finally(() => setLoaded(true))

  useEffect(() => {
    load()
  }, [])

  const g = detail?.guest

  return (
    <div className="grid gap-5">
      <Toolbar className="mb-0">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            load()
          }}
          className="flex w-full items-center gap-2 sm:w-auto"
        >
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-white/30" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, email or phone"
              className="w-full rounded-lg border border-white/10 bg-void/50 py-2 pl-9 pr-3 text-[12px] text-white placeholder:text-white/25 focus:border-glow/40 focus:outline-none"
            />
          </div>
          <Button type="submit" variant="secondary">Search</Button>
        </form>
        <span className="ml-auto text-[11px] text-white/30">{guests.length} guest{guests.length === 1 ? '' : 's'}</span>
      </Toolbar>

      <Panel title="Guest book" subtitle="Profiles created by bookings and the front desk" bodyClassName="p-2 md:p-3">
        {guests.length ? (
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Guest', 'Tier', 'Stays', 'Last stay', 'People', 'Last value', 'Lifetime', ''].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {guests.map((guest: any) => (
                  <tr key={guest.id} className="border-t border-white/[0.05] transition hover:bg-white/[0.03]">
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-glow/15 to-glow-2/15 text-[10.5px] text-white/75">
                          {(guest.first_name?.[0] ?? '') + (guest.last_name?.[0] ?? '')}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-white/85">{guest.first_name} {guest.last_name}</div>
                          <div className="truncate text-[10px] text-white/30">{guest.email ?? '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3"><Badge tone={guest.loyalty_tier === 'gold' ? 'confirmed' : 'normal'}>{guest.loyalty_tier ?? 'standard'}</Badge></td>
                    <td className="px-3 py-3 tabular-nums text-white/65">{guest.stay_count ?? 0}</td>
                    <td className="px-3 py-3">
                      <div className="text-white/60">{guest.last_stay ?? '—'}</div>
                      <div className="text-[10px] text-white/25">{guest.last_room ?? ''}{guest.last_reference ? ` · ${guest.last_reference}` : ''}</div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-white/55">{guest.last_guests ?? '—'}</td>
                    <td className="px-3 py-3 tabular-nums text-white/70">{guest.last_total != null ? money(guest.last_total) : '—'}</td>
                    <td className="px-3 py-3 tabular-nums text-gold/80">{guest.lifetime_value != null ? money(guest.lifetime_value) : '—'}</td>
                    <td className="px-3 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => get(`/api/admin/guests/${guest.id}`).then(setDetail)}>View</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : loaded ? (
          <EmptyState icon={<UserRound className="size-6" />} title={q ? 'No guest matches that search' : 'The guest book is empty'} hint={q ? 'Try a shorter query or the email address.' : 'Guests are created when a reservation is made.'} />
        ) : null}
      </Panel>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title={g ? `${g.first_name} ${g.last_name}` : 'Guest'} subtitle={g?.loyalty_tier ? `${g.loyalty_tier} tier · ${g.stay_count ?? 0} stays` : undefined}>
        {g && (
          <div className="grid gap-6">
            <div className="flex flex-wrap gap-2">
              {g.email && <a href={`mailto:${g.email}`} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11.5px] text-white/65 hover:text-white"><Mail className="size-3" /> {g.email}</a>}
              {g.phone && <a href={`tel:${g.phone}`} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11.5px] text-white/65 hover:text-white"><Phone className="size-3" /> {g.phone}</a>}
            </div>
            <KeyValue
              items={[
                { label: 'Country', value: g.country ?? '—' },
                { label: 'Language', value: g.language ?? '—' },
                { label: 'Tier', value: g.loyalty_tier ?? 'standard' },
                { label: 'Stays', value: g.stay_count ?? 0 },
                { label: 'Notes', value: g.notes ?? '—' },
                { label: 'Since', value: g.created_at?.slice(0, 10) ?? '—' },
              ]}
            />
            {Array.isArray(detail.reservations) && detail.reservations.length > 0 && (
              <div>
                <h3 className="mb-2 text-[10px] uppercase tracking-[0.18em] text-white/35">Recent stays</h3>
                <ul className="grid gap-2">
                  {detail.reservations.map((r: any) => (
                    <li key={r.id} className="pms-inset grid gap-1 px-3 py-2.5 text-[12px]">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[10.5px] text-glow/70">{r.reference}</span>
                        <span className="text-white/50">{r.check_in} → {r.check_out}</span>
                        <span className="ml-auto"><Badge>{r.status}</Badge></span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-white/35">
                        <span>{r.room_type ?? 'Room'}{r.room_number ? ` · ${r.room_number}` : ''}</span>
                        <span>·</span>
                        <span>{Number(r.adults ?? 1)} adults{Number(r.children ?? 0) ? `, ${r.children} children` : ''}</span>
                        <span>·</span>
                        <span className="tabular-nums text-white/55">{money(r.total)} · {Number(r.nights ?? 0) || Math.max(1, (new Date(r.check_out).getTime() - new Date(r.check_in).getTime()) / 86400000)} nights</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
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
