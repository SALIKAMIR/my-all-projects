import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button } from '../components/Button'
import { DateField } from '../components/DateField'
import { ExperienceCard } from '../components/ExperienceCard'
import { Field, FormMessage, Input, Textarea } from '../components/Field'
import { Modal } from '../components/Modal'
import { PageHero } from '../components/PageHero'
import { Section } from '../components/Section'
import { Segmented } from '../components/Segmented'
import { Stepper } from '../components/Stepper'
import { Tilt } from '../components/Tilt'
import { useToast } from '../components/Toast'
import { EXPERIENCES, type Experience } from '@shared/content'
import { postJson } from '../lib/api'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { formatShort } from '@shared/dates'
import { validateExperience, type FieldErrors } from '@shared/validation'

type Filter = 'all' | 'winter' | 'summer'

export function Experiences() {
  useDocumentTitle('Experiences')
  const [params, setParams] = useSearchParams()
  const season = (['winter', 'summer'].includes(params.get('season') ?? '') ? params.get('season') : 'all') as Filter
  const [booking, setBooking] = useState<Experience | null>(null)
  const items = EXPERIENCES.filter((e) => season === 'all' || e.season === season || e.season === 'all')
  return (
    <>
      <PageHero image="ski" eyebrow="Experiences" title={['The mountain,', 'arranged for you']} intro="Our concierge books guides, huts, flights and tables. Save what you like and we will plan it with you before you arrive." position="50% 55%" />
      <Section labelledBy="exp-h">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <h2 id="exp-h" className="font-display text-title">
            {items.length} things to do
          </h2>
          <Segmented
            label="Season"
            value={season}
            onChange={(v) => setParams(v === 'all' ? {} : { season: v }, { replace: true, preventScrollReset: true })}
            options={[
              { value: 'all', label: 'All seasons' },
              { value: 'winter', label: 'Winter' },
              { value: 'summer', label: 'Summer' },
            ]}
          />
        </div>
        <div className="mt-12 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <Tilt key={item.id} max={4} glare={false}>
              <ExperienceCard item={item} onBook={setBooking} />
            </Tilt>
          ))}
        </div>
      </Section>
      <Modal open={!!booking} onClose={() => setBooking(null)} title={booking?.name ?? ''} description={booking?.price}>
        {booking && <ExperienceForm experience={booking} onDone={() => setBooking(null)} />}
      </Modal>
    </>
  )
}

function ExperienceForm({ experience, onDone }: { experience: Experience; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({ date: null as string | null, guests: 2, name: '', email: '', notes: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<{ loading: boolean; error?: string }>({ loading: false })
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
  }
  const submit = async () => {
    const body = { experience: experience.id, date: form.date, guests: form.guests, name: form.name, email: form.email, notes: form.notes }
    const errs = validateExperience(body)
    setErrors(errs)
    if (Object.keys(errs).length) return setStatus({ loading: false, error: 'Please check the highlighted fields.' })
    setStatus({ loading: true })
    const res = await postJson<{ reference: string; total: number }>('/api/experiences', body)
    if (!res.ok) {
      setErrors(res.fieldErrors ?? {})
      return setStatus({ loading: false, error: res.error })
    }
    toast(`${experience.name} requested for ${formatShort(form.date!)}. Ref ${res.data.reference}.`)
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
      <Stepper label="Guests" value={form.guests} min={1} max={20} onChange={(n) => set('guests', n)} />
      <Field label="Name" error={errors.name}>
        <Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
      </Field>
      <Field label="Notes" optional error={errors.notes}>
        <Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
      </Field>
      {status.error && <FormMessage tone="error">{status.error}</FormMessage>}
      <Button type="submit" loading={status.loading} size="lg">
        Request experience
      </Button>
    </form>
  )
}
