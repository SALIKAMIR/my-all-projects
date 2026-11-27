import { useState } from 'react'

import { Button } from '../components/Button'
import { DateField } from '../components/DateField'
import { Field, FormMessage, Input, Select, Textarea } from '../components/Field'
import { PageHero } from '../components/PageHero'
import { Photo } from '../components/Photo'
import { Reveal } from '../components/Reveal'
import { Section, SectionHeading } from '../components/Section'
import { Stepper } from '../components/Stepper'
import { useToast } from '../components/Toast'
import { TimeChips } from '../components/TimeChips'
import { TASTING_MENU, VENUES } from '@shared/content'
import { postJson } from '../lib/api'
import { cx } from '../lib/cx'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { formatShort, weekday } from '@shared/dates'
import { validateTable, type FieldErrors } from '@shared/validation'

export function Dining() {
  useDocumentTitle('Dining')
  return (
    <>
      <PageHero image="dining" eyebrow="Dining" title={['Two kitchens', 'and a cellar']} intro="Dinner facing the peaks at Lumière, long lunches and fondue on the Terrace, and 900 bottles below." position="50% 50%" />
      {VENUES.map((v, i) => (
        <Section key={v.id} tone={i % 2 ? 'surface' : 'snow'} labelledBy={`venue-${v.id}`}>
          <div className={cx('grid items-center gap-12 md:grid-cols-2 md:gap-20', i % 2 === 1 && 'md:[&>*:first-child]:order-2')}>
            <Reveal className="grid grid-cols-[1.4fr_1fr] gap-3">
              <Photo image={v.image} ratio="3/4" className="rounded-[var(--radius-xs)]" />
              <Photo image={v.detail} ratio="3/4" className="mt-16 rounded-[var(--radius-xs)]" />
            </Reveal>
            <Reveal delay={0.1}>
              <SectionHeading id={`venue-${v.id}`} eyebrow={v.kind} title={v.name} intro={v.description} />
              <dl className="mt-8 grid gap-4 border-t border-line pt-6 text-[15px]">
                <div className="flex justify-between gap-6">
                  <dt className="text-muted">Hours</dt>
                  <dd className="text-right">{v.hours}</dd>
                </div>
                <div className="flex justify-between gap-6">
                  <dt className="text-muted">Prices</dt>
                  <dd className="text-right">{v.note}</dd>
                </div>
              </dl>
              {v.id === 'lumiere' && (
                <ol className="mt-8 grid gap-3">
                  {TASTING_MENU.map((c, n) => (
                    <li key={c.course} className="grid grid-cols-[28px_90px_1fr] items-baseline gap-3 text-[15px]">
                      <span className="text-sm text-muted tabular-nums">{String(n + 1).padStart(2, '0')}</span>
                      <span className="caps text-glacier-deep">{c.course}</span>
                      <span>{c.dish}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Reveal>
          </div>
        </Section>
      ))}
      <Section tone="dusk" labelledBy="reserve-h" id="reserve">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionHeading
            id="reserve-h"
            tone="light"
            eyebrow="Reservations"
            title="Reserve a table"
            intro="Hotel guests are always seated, but Lumière fills early in season. For more than ten, or for the cellar table, write to us."
          />
          <TableForm />
        </div>
      </Section>
    </>
  )
}

function TableForm() {
  const toast = useToast()
  const [form, setForm] = useState({ venue: VENUES[0].id, date: null as string | null, time: null as string | null, party: 2, name: '', email: '', notes: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<{ loading: boolean; error?: string; done?: string }>({ loading: false })
  const venue = VENUES.find((v) => v.id === form.venue)!
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
    setStatus({ loading: false })
  }

  const submit = async () => {
    const errs = validateTable(form)
    setErrors(errs)
    if (Object.keys(errs).length) return setStatus({ loading: false, error: 'Please check the highlighted fields.' })
    setStatus({ loading: true })
    const res = await postJson<{ reference: string }>('/api/tables', form)
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {})
      return setStatus({ loading: false, error: res.error })
    }
    setStatus({ loading: false, done: `Your table at ${venue.name} on ${formatShort(form.date!)} at ${form.time} is booked. Reference ${res.data.reference}.` })
    toast('Table booked. It is in My stays.')
    setForm((f) => ({ ...f, date: null, time: null, notes: '' }))
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      className="grid gap-8 bg-surface p-6 text-ink md:p-10"
    >
      <div className="grid gap-8 md:grid-cols-2">
        <Field label="Restaurant" error={errors.venue}>
          <Select value={form.venue} onChange={(e) => set('venue', e.target.value)}>
            {VENUES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <DateField value={form.date} onChange={(d) => set('date', d)} error={errors.date} isDisabled={(iso) => venue.closedDays.includes(weekday(iso))} />
      </div>
      <TimeChips times={venue.times} value={form.time} onChange={(t) => set('time', t)} error={errors.time} />
      <Stepper label="Guests" value={form.party} min={1} max={10} onChange={(n) => set('party', n)} />
      <div className="grid gap-8 md:grid-cols-2">
        <Field label="Name" error={errors.name}>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
        </Field>
      </div>
      <Field label="Notes" optional error={errors.notes} hint="Allergies, a birthday, a table by the window">
        <Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>
      {status.error && <FormMessage tone="error">{status.error}</FormMessage>}
      {status.done && <FormMessage tone="success">{status.done}</FormMessage>}
      <Button type="submit" size="lg" loading={status.loading} className="justify-self-start">
        Reserve
      </Button>
    </form>
  )
}
