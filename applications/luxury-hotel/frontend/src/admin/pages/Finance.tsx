import { Banknote, FileText, Plus, Receipt, Search, TrendingUp, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'

import { get, post } from '../api'
import { Badge, Button, Drawer, EmptyState, Input, KeyValue, Kpi, Panel, Select, Toolbar } from '../ui'

export function FinancePage() {
  const [folios, setFolios] = useState<any[]>([])
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<any>(null)
  const [chargeForm, setChargeForm] = useState({ description: '', department: 'other', amount: 0 })
  const [payForm, setPayForm] = useState({ amount: 0, method: 'cash' })
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [kpis, setKpis] = useState<any>(null)

  const load = () => {
    get('/api/admin/folios')
      .then((d: any) => setFolios(d.folios ?? []))
      .catch(() => {})
      .finally(() => setLoading(false))
    get('/api/admin/dashboard')
      .then((d: any) => setKpis(d.kpis ?? null))
      .catch(() => {})
  }

  useEffect(() => {
    load()
  }, [])

  const open = (id: string) => {
    setNotice('')
    get(`/api/admin/folios/${id}`).then(setSelected)
  }

  const refresh = () => {
    if (selected) open(selected.folio.id)
    load()
  }

  const addCharge = async () => {
    if (!selected) return
    await post(`/api/admin/folios/${selected.folio.id}/charges`, chargeForm)
    setChargeForm({ description: '', department: 'other', amount: 0 })
    refresh()
  }

  const addPayment = async () => {
    if (!selected) return
    await post(`/api/admin/folios/${selected.folio.id}/payments`, payForm)
    setPayForm({ amount: 0, method: 'cash' })
    refresh()
  }

  const makeInvoice = async () => {
    if (!selected) return
    try {
      const res: any = await post(`/api/admin/folios/${selected.folio.id}/invoice`, {})
      setNotice(`Invoice ${res.number} created.`)
      refresh()
    } catch (err: any) {
      setNotice(err.message)
    }
  }

  const visible = folios.filter((f) => {
    const hay = `${f.reservation_reference ?? ''} ${f.guest ?? ''} ${f.number ?? ''}`.toLowerCase()
    return hay.includes(query.toLowerCase())
  })

  const charges = (selected?.charges ?? []).filter((c: any) => !c.voided)
  const totalCharges = charges.reduce((s: number, c: any) => s + Number(c.amount ?? 0), 0)
  const totalPaid = (selected?.payments ?? []).reduce((s: number, p: any) => s + Number(p.amount ?? 0), 0)

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Posted revenue" value={money(kpis?.totalRevenue)} hint="All folio charges, all stays" icon={<TrendingUp className="size-4" />} />
        <Kpi label="Room revenue" value={money(kpis?.roomRevenue)} hint="Accommodation only" tone="violet" icon={<Banknote className="size-4" />} />
        <Kpi label="Payments today" value={money(kpis?.paymentsToday)} hint="Recorded at the desk" tone="gold" icon={<Wallet className="size-4" />} />
        <Kpi label="Open folios" value={folios.filter((f) => f.status === 'open').length} hint="Awaiting settlement" />
      </div>

      <Toolbar className="mb-0">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-white/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a folio or reference"
            className="w-full rounded-lg border border-white/10 bg-void/50 py-2 pl-9 pr-3 text-[12px] text-white placeholder:text-white/25 focus:border-glow/40 focus:outline-none"
          />
        </div>
        <div className="ml-auto flex gap-4 text-[11px] text-white/35">
          <span><span className="text-white/75">{folios.filter((f) => f.status === 'open').length}</span> open</span>
          <span className="text-white/15">·</span>
          <span><span className="text-white/75">{folios.length}</span> total</span>
        </div>
      </Toolbar>

      <Panel title="Guest folios" subtitle="Charges and payments posted against each stay" bodyClassName="p-2 md:p-3">
        {loading ? (
          <div className="grid gap-2 p-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-white/[0.03]" />)}</div>
        ) : visible.length ? (
          <div className="pms-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[12.5px]">
              <thead>
                <tr className="text-left">
                  {['Folio', 'Reservation', 'Guest', 'Status', 'Charges', 'Paid', 'Balance', ''].map((h) => (
                    <th key={h} className="px-3 py-2.5 text-[9.5px] font-medium uppercase tracking-[0.15em] text-white/30">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((f) => {
                  const balance = Number(f.charges ?? 0) - Number(f.paid ?? 0)
                  return (
                    <tr key={f.id} className="border-t border-white/[0.05] transition hover:bg-white/[0.03]">
                      <td className="px-3 py-3 font-mono text-[11px] text-glow/80">{f.number ?? f.id?.slice(0, 6)}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-white/50">{f.reference ?? f.reservation_reference ?? '—'}</td>
                      <td className="px-3 py-3 text-white/80">{f.guest ?? '—'}</td>
                      <td className="px-3 py-3"><Badge>{f.status ?? 'open'}</Badge></td>
                      <td className="px-3 py-3 tabular-nums text-white/65">{money(f.charges)}</td>
                      <td className="px-3 py-3 tabular-nums text-white/65">{money(f.paid)}</td>
                      <td className={`px-3 py-3 tabular-nums ${balance > 0 ? 'text-gold' : 'text-positive/80'}`}>{money(balance)}</td>
                      <td className="px-3 py-3 text-right"><Button size="sm" variant="ghost" onClick={() => open(f.id)}>Open</Button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={<Wallet className="size-6" />} title="No folios yet" hint="A folio is opened automatically when a guest checks in." />
        )}
      </Panel>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Folio ${selected.folio?.number ?? ''}` : 'Folio'}
        subtitle={selected ? `Balance ${money(Number(totalCharges) - Number(totalPaid))}` : undefined}
        footer={
          <div className="flex items-center justify-between gap-3">
            <Button variant="secondary" onClick={makeInvoice} icon={<FileText className="size-3.5" />}>Generate invoice</Button>
            <span className="text-[11px] text-white/30">Payments are recorded, not charged.</span>
          </div>
        }
      >
        {selected && (
          <div className="grid gap-6">
            {notice && <p className="rounded-lg border border-glow/25 bg-glow/10 px-3 py-2 text-[12px] text-glow">{notice}</p>}

            <KeyValue
              items={[
                { label: 'Reservation', value: selected.folio?.reservation_reference ?? selected.folio?.reservation_id ?? '—' },
                { label: 'Status', value: <Badge>{selected.folio?.status ?? 'open'}</Badge> },
                { label: 'Charges', value: money(totalCharges) },
                { label: 'Paid', value: money(totalPaid) },
                { label: 'Balance', value: <span className={totalCharges - totalPaid > 0 ? 'text-gold' : 'text-positive'}>{money(totalCharges - totalPaid)}</span> },
              ]}
            />

            <section>
              <h3 className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-white/35"><Receipt className="size-3" /> Charges</h3>
              {charges.length ? (
                <ul className="grid gap-1">
                  {charges.map((c: any) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 border-b border-white/[0.05] py-2 text-[12px] last:border-0">
                      <div>
                        <div className="text-white/80">{c.description}</div>
                        <div className="text-[10px] uppercase tracking-wider text-white/25">{c.department} · {c.posted_at?.slice(0, 10) ?? ''}</div>
                      </div>
                      <span className="tabular-nums text-white/70">{money(c.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11.5px] text-white/30">Nothing posted yet.</p>
              )}
              <div className="mt-3 grid grid-cols-[1fr_110px_96px] gap-2">
                <Input placeholder="Description" value={chargeForm.description} onChange={(e: any) => setChargeForm({ ...chargeForm, description: e.target.value })} />
                <Select value={chargeForm.department} onChange={(e: any) => setChargeForm({ ...chargeForm, department: e.target.value })}>
                  {['rooms', 'dining', 'spa', 'experiences', 'transport', 'other', 'tax'].map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
                <Input type="number" placeholder="Amount" value={chargeForm.amount} onChange={(e: any) => setChargeForm({ ...chargeForm, amount: Number(e.target.value) })} />
              </div>
              <Button size="sm" className="mt-2" onClick={addCharge} disabled={!chargeForm.description || !chargeForm.amount} icon={<Plus className="size-3" />}>Post charge</Button>
            </section>

            <section>
              <h3 className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-white/35"><Wallet className="size-3" /> Payments</h3>
              {(selected.payments ?? []).length ? (
                <ul className="grid gap-1">
                  {selected.payments.map((p: any) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 border-b border-white/[0.05] py-2 text-[12px] last:border-0">
                      <div>
                        <div className="capitalize text-white/80">{p.method}</div>
                        <div className="text-[10px] uppercase tracking-wider text-white/25">{p.status} · {p.created_at?.slice(0, 10) ?? ''}</div>
                      </div>
                      <span className="tabular-nums text-white/70">{money(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11.5px] text-white/30">No payments recorded.</p>
              )}
              <div className="mt-3 grid grid-cols-[1fr_120px_auto] gap-2">
                <Input type="number" placeholder="Amount" value={payForm.amount} onChange={(e: any) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
                <Select value={payForm.method} onChange={(e: any) => setPayForm({ ...payForm, method: e.target.value })}>
                  {['cash', 'card', 'upi', 'bank', 'online'].map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
                <Button size="sm" variant="secondary" onClick={addPayment} disabled={!payForm.amount}>Record</Button>
              </div>
            </section>

            {selected.invoice && (
              <div className="pms-inset px-3 py-2.5 text-[12px] text-white/60">
                Invoice <span className="font-mono text-glow/80">{selected.invoice.number}</span> · balance {money(selected.invoice.balance)}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}

function money(value: any) {
  return new Intl.NumberFormat('en-CH', { style: 'currency', currency: 'CHF', maximumFractionDigits: 2 }).format(Number(value) || 0)
}
