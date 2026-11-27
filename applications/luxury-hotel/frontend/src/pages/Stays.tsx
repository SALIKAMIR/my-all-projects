import { BedDouble, Bookmark, LogOut, Send, X } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '../components/Badge'
import { Button, ButtonLink } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { Field, FormMessage, Input } from '../components/Field'
import { PageHero } from '../components/PageHero'
import { Photo } from '../components/Photo'
import { Section } from '../components/Section'
import { useToast } from '../components/Toast'
import { EXPERIENCES, STAYS } from '@shared/content'
import { useCurrency } from '../lib/currency'
import { useStays } from '../lib/stays'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { formatShort, todayISO } from '@shared/dates'

type Guest = { firstName: string; lastName: string; email: string; phone: string | null; loyaltyTier: string; dietary: string | null }
type Reservation = {
  id: string; reference: string; status: string; checkIn: string; checkOut: string; nights: number; adults: number; children: number;
  roomType: string | null; roomNumber: string | null; total: number; balanceDue: number; paymentStatus: string; currency: string;
  canCancel: boolean; canModify: boolean; cancellationDeadline: string; isSample: boolean
}
type Invoice = { id: string; number: string; total: number; amount_paid: number; balance: number; status: string; issued_at: string; reference: string }
type GuestData = { guest: Guest; reservations: Reservation[]; invoices: Invoice[]; requests: any[]; dining: any[]; spa: any[]; experiences: any[] }

export function Stays() {
  useDocumentTitle(STAYS.title)
  const { saved, toggleSaved } = useStays()
  const { format } = useCurrency()
  const toast = useToast()
  const [session, setSession] = useState<GuestData | null>(null)
  const [loading, setLoading] = useState(false)
  const [lookup, setLookup] = useState({ reference: '', email: '' })
  const [error, setError] = useState<string | null>(null)
  const [requestMsg, setRequestMsg] = useState('')
  const [requestStatus, setRequestStatus] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/guest/me', { credentials: 'include' })
      if (!res.ok) throw new Error('session')
      const data = (await res.json()) as GuestData
      setSession(data)
    } catch {
      setSession(null)
    } finally {
      setLoading(false)
    }
  }

  // try existing session on mount
  useState(() => { load() })

  const submitLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/guest/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference: lookup.reference, email: lookup.email }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(data.error ?? 'Could not match that reference and email.')
      }
      await load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    await fetch('/api/guest/logout', { method: 'POST', credentials: 'include' })
    setSession(null)
  }

  const cancel = async (id: string) => {
    const res = await fetch(`/api/guest/reservations/${id}/cancel`, { method: 'POST', credentials: 'include' })
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      toast(data.error ?? 'Could not cancel.')
      return
    }
    toast('Reservation cancelled.')
    load()
  }

  const sendRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (requestMsg.trim().length < 3) return
    const res = await fetch('/api/guest/requests', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: requestMsg, kind: 'service' }),
    })
    if (res.ok) {
      setRequestStatus('Request sent. Our team will be in touch.')
      setRequestMsg('')
      load()
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      setRequestStatus(data.error ?? 'Could not send.')
    }
  }

  const savedItems = EXPERIENCES.filter((e) => saved.includes(e.id))

  if (loading && !session) return <div className="flex min-h-[40vh] items-center justify-center text-muted">Loading…</div>

  if (!session) {
    return (
      <>
        <PageHero image="terrace" height="short" eyebrow="Your trip" title={[STAYS.title]} intro={STAYS.intro} position="50% 45%" />
        <Section labelledBy="stays-h">
          <div className="mx-auto max-w-md">
            <h2 id="stays-h" className="font-display text-title">Find your booking</h2>
            <p className="mt-2 text-muted">Enter the reference from your confirmation and the email used to book. We will send you a secure link to manage your stay.</p>
            <form onSubmit={submitLookup} className="mt-8 grid gap-6">
              <Field label="Booking reference">
                <Input value={lookup.reference} onChange={(e) => setLookup((l) => ({ ...l, reference: e.target.value.toUpperCase() }))} placeholder="AH-XXXXXX" autoComplete="off" />
              </Field>
              <Field label="Email">
                <Input type="email" value={lookup.email} onChange={(e) => setLookup((l) => ({ ...l, email: e.target.value }))} autoComplete="email" />
              </Field>
              {error && <FormMessage tone="error">{error}</FormMessage>}
              <Button type="submit" size="lg" loading={loading}>Find my booking</Button>
            </form>
          </div>
        </Section>
      </>
    )
  }

  const g = session.guest
  const today = todayISO()
  const upcoming = session.reservations.filter((r) => r.status !== 'cancelled' && r.checkIn >= today)
  const past = session.reservations.filter((r) => r.status === 'cancelled' || r.checkIn < today)

  return (
    <>
      <PageHero image="terrace" height="short" eyebrow="Your trip" title={[`Welcome, ${g.firstName}`]} intro={g.email} position="50% 45%" />
      <Section labelledBy="stays-h">
        <div className="flex items-center justify-between">
          <h2 id="stays-h" className="font-display text-title">Your reservations</h2>
          <Button variant="ghost" onClick={logout}><LogOut className="mr-2 size-4" /> Sign out</Button>
        </div>

        {upcoming.length === 0 && past.length === 0 && (
          <EmptyState className="mt-8" icon={<BedDouble className="size-6" strokeWidth={1.25} />} title="No reservations yet" action={<ButtonLink to="/booking">Book a stay</ButtonLink>}>
            Your bookings will appear here once you have one.
          </EmptyState>
        )}

        <ul className="mt-8 grid gap-4">
          {[...upcoming, ...past].map((r) => (
            <li key={r.id} className="grid gap-4 border border-line bg-surface p-5 sm:grid-cols-[1fr_auto]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="glacier">{r.roomType ?? 'Room'}</Badge>
                  <Badge tone={r.status === 'cancelled' ? 'danger' : 'neutral'}>{r.status}</Badge>
                  <span className="text-sm text-muted">Ref {r.reference}</span>
                </div>
                <h3 className="mt-2 font-display text-[22px]">{r.roomType ?? 'Room'} {r.roomNumber ? `· Room ${r.roomNumber}` : ''}</h3>
                <p className="text-[15px]">{formatShort(r.checkIn)} – {formatShort(r.checkOut)} · {r.nights} nights</p>
                <p className="text-sm text-muted">{r.adults} adults{r.children ? `, ${r.children} children` : ''} · {format(r.total, { cents: true })} · {r.paymentStatus}</p>
                {r.balanceDue > 0 && <p className="text-sm text-danger">Balance due: {format(r.balanceDue, { cents: true })}</p>}
              </div>
              <div className="flex flex-col gap-2 sm:items-end">
                {r.canCancel && (
                  <Button variant="ghost" size="sm" onClick={() => cancel(r.id)}>Cancel</Button>
                )}
              </div>
            </li>
          ))}
        </ul>

        <h2 className="mt-16 font-display text-[30px]">Dining</h2>
        {session.dining.length ? (
          <ul className="mt-4 grid gap-2 text-sm">
            {session.dining.map((d: any) => <li key={d.reference} className="border-b border-line py-2">{d.reference} · {d.venue_id} · {d.date} {d.time} · {d.party} guests · {d.status}</li>)}
          </ul>
        ) : <p className="mt-2 text-muted">No dining reservations.</p>}

        <h2 className="mt-16 font-display text-[30px]">Spa</h2>
        {session.spa.length ? (
          <ul className="mt-4 grid gap-2 text-sm">
            {session.spa.map((s: any) => <li key={s.reference} className="border-b border-line py-2">{s.reference} · {s.treatment_name} · {s.date} {s.time} · {s.status}</li>)}
          </ul>
        ) : <p className="mt-2 text-muted">No spa appointments.</p>}

        <h2 className="mt-16 font-display text-[30px]">Experiences</h2>
        {session.experiences.length ? (
          <ul className="mt-4 grid gap-2 text-sm">
            {session.experiences.map((e: any) => <li key={e.reference} className="border-b border-line py-2">{e.reference} · {e.experience_id} · {e.date} · {e.guests} guests · {e.status}</li>)}
          </ul>
        ) : <p className="mt-2 text-muted">No experience bookings.</p>}

        <h2 className="mt-16 font-display text-[30px]">Invoices</h2>
        {session.invoices.length ? (
          <ul className="mt-4 grid gap-2 text-sm">
            {session.invoices.map((inv: any) => <li key={inv.id} className="border-b border-line py-2">{inv.number} · {inv.status} · {Number(inv.total).toFixed(2)} · paid {Number(inv.amount_paid).toFixed(2)} · balance {Number(inv.balance).toFixed(2)}</li>)}
          </ul>
        ) : <p className="mt-2 text-muted">No invoices.</p>}

        <h2 className="mt-16 font-display text-[30px]">Service request</h2>
        <form onSubmit={sendRequest} className="mt-4 grid gap-4">
          <Field label="What do you need?">
            <Input value={requestMsg} onChange={(e) => setRequestMsg(e.target.value)} placeholder="Extra towels, late checkout, a transfer…" />
          </Field>
          {requestStatus && <FormMessage tone="success">{requestStatus}</FormMessage>}
          <Button type="submit" size="sm" className="justify-self-start"><Send className="mr-2 size-4" /> Send request</Button>
        </form>

        <h2 className="mt-16 font-display text-[30px]">Saved experiences</h2>
        {savedItems.length ? (
          <ul className="mt-6 grid gap-3">
            {savedItems.map((e) => (
              <li key={e.id} className="flex items-center gap-4 border-b border-line pb-3">
                <Photo image={e.image} ratio="1/1" className="w-16 shrink-0 rounded-[var(--radius-xs)]" />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[20px] leading-tight">{e.name}</p>
                  <p className="text-sm text-muted">{e.duration} · {e.price}</p>
                </div>
                <button type="button" className="inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-frost hover:text-ink" aria-label={`Remove ${e.name}`} onClick={() => { toggleSaved(e.id); toast(`${e.name} removed`) }}>
                  <X className="size-4" strokeWidth={1.5} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState className="mt-6" icon={<Bookmark className="size-6" strokeWidth={1.25} />} title="No saved experiences" action={<ButtonLink to="/experiences" variant="outline">Browse experiences</ButtonLink>}>
            Save guided days, huts and flights and our concierge will plan them with you.
          </EmptyState>
        )}
      </Section>
    </>
  )
}
