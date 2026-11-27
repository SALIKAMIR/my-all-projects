import { Clock } from 'lucide-react'
import { useState } from 'react'

import { Button } from '../components/Button'
import { DateField } from '../components/DateField'
import { Field, FormMessage, Input } from '../components/Field'
import { Modal } from '../components/Modal'
import { PageHero } from '../components/PageHero'
import { Photo } from '../components/Photo'
import { Reveal } from '../components/Reveal'
import { Section, SectionHeading } from '../components/Section'
import { Segmented } from '../components/Segmented'
import { TimeChips } from '../components/TimeChips'
import { useToast } from '../components/Toast'
import { SPA, TREATMENTS, type Treatment } from '@shared/content'
import { postJson } from '../lib/api'
import { useCurrency } from '../lib/currency'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { formatShort } from '@shared/dates'
import { validateTreatment, type FieldErrors } from '@shared/validation'

export function Spa() {
  useDocumentTitle('Stone Spa')
  const { format } = useCurrency()
  const [category, setCategory] = useState('All')
  const [booking, setBooking] = useState<Treatment | null>(null)
  const list = TREATMENTS.filter((t) => category === 'All' || t.category === category)
  return (
    <>
      <PageHero image="spa" eyebrow="Stone Spa" title={['Warm water,', 'cold air']} intro="Open to hotel guests every day from 07:00 to 21:00." position="50% 50%" />
      <Section labelledBy="spa-intro">
        <div className="grid gap-12 md:grid-cols-[1fr_1fr] md:gap-20">
          <Reveal>
            <SectionHeading id="spa-intro" eyebrow="The spa" title="Cut into the hillside" intro={SPA.intro} />
            <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6">
              {SPA.facilities.map((f) => (
                <div key={f.label} className="border-t border-line pt-4">
                  <dt className="text-[15px] text-muted">{f.label}</dt>
                  <dd className="mt-1 font-display text-[28px]">{f.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={0.1} className="grid grid-cols-2 gap-3">
            <Photo image="sauna" ratio="3/4" className="rounded-[var(--radius-xs)]" />
            <Photo image="bath" ratio="3/4" className="mt-14 rounded-[var(--radius-xs)]" />
          </Reveal>
        </div>
      </Section>
      <Section tone="surface" labelledBy="treat-h">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading id="treat-h" eyebrow="Treatments" title="Book a treatment" />
          <Segmented label="Treatment type" value={category} onChange={setCategory} options={SPA.categories.map((c) => ({ value: c, label: c }))} />
        </div>
        <ul className="mt-12 border-t border-line">
          {list.map((t) => (
            <li key={t.id} className="grid gap-4 border-b border-line py-7 md:grid-cols-[1.2fr_2fr_auto] md:items-center md:gap-10">
              <div>
                <p className="caps text-glacier-deep">{t.category}</p>
                <h3 className="mt-2 font-display text-[26px] leading-tight">{t.name}</h3>
              </div>
              <p className="text-[16px] text-muted">{t.description}</p>
              <div className="flex items-center justify-between gap-6 md:justify-end">
                <p className="text-[15px] whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <Clock className="size-3.5" strokeWidth={1.5} aria-hidden /> {t.minutes} min
                  </span>
                  <span className="ml-4">{format(t.price)}</span>
                </p>
                <Button variant="outline" size="sm" onClick={() => setBooking(t)} aria-label={`Book ${t.name}`}>
                  Book
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Section>
      <Modal open={!!booking} onClose={() => setBooking(null)} title={booking?.name ?? ''} description={booking ? `${booking.minutes} minutes · ${format(booking.price)}` : undefined}>
        {booking && <TreatmentForm treatment={booking} onDone={() => setBooking(null)} />}
      </Modal>
    </>
  )
}

function TreatmentForm({ treatment, onDone }: { treatment: Treatment; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ date: null as string | null, time: null as string | null, name: '', email: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<{ loading: boolean; error?: string }>({ loading: false })
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
  }
  const submit = async () => {
    const body = { ...form, treatment: treatment.id }
    const errs = validateTreatment(body, SPA.times)
    setErrors(errs)
    if (Object.keys(errs).length) return setStatus({ loading: false, error: 'Please check the highlighted fields.' })
    setStatus({ loading: true })
    const res = await postJson<{ reference: string }>('/api/spa', body)
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {})
      return setStatus({ loading: false, error: res.error })
    }
    toast(`${treatment.name} booked for ${formatShort(form.date!)} at ${form.time}. Ref ${res.data.reference}.`)
    onDone()
  }
  return (
    <form
      noValidate
      className="grid gap-7"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <DateField value={form.date} onChange={(d) => set('date', d)} error={errors.date} />
      <TimeChips times={SPA.times} value={form.time} onChange={(t) => set('time', t)} error={errors.time} />
      <Field label="Name" error={errors.name}>
        <Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
      </Field>
      {status.error && <FormMessage tone="error">{status.error}</FormMessage>}
      <Button type="submit" loading={status.loading} size="lg">
        Book treatment
      </Button>
    </form>
  )
}
