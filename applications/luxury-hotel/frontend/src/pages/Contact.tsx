import { Mail, MapPin, Phone } from 'lucide-react'
import { useState } from 'react'

import { Accordion } from '../components/Accordion'
import { Button } from '../components/Button'
import { Field, FormMessage, Input, Select, Textarea } from '../components/Field'
import { PageHero } from '../components/PageHero'
import { Section, SectionHeading } from '../components/Section'
import { ValleyMap } from '../components/ValleyMap'
import { CONTACT, FAQ, SITE } from '@shared/content'
import { postJson } from '../lib/api'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { validateContact, type FieldErrors } from '@shared/validation'

export function Contact() {
  useDocumentTitle('Contact')
  return (
    <>
      <PageHero image="exterior" height="short" eyebrow="Contact" title={['Write to us']} intro="Reception and the concierge answer day and night, usually within the hour." position="50% 50%" />
      <Section labelledBy="contact-h">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.25fr] lg:gap-20">
          <div>
            <SectionHeading id="contact-h" eyebrow="Reception" title="Ask us anything" intro="Rooms, tables, transfers or a surprise for someone: tell us and we will arrange it." />
            <ul className="mt-10 grid gap-5 text-[16px]">
              <li className="flex items-start gap-4">
                <Phone className="mt-1 size-4 text-glacier-deep" strokeWidth={1.5} aria-hidden />
                <a href={SITE.phoneHref} className="inline-flex min-h-10 items-center rounded-[var(--radius-xs)] hover:text-glacier-deep">
                  {SITE.phone}
                </a>
              </li>
              <li className="flex items-start gap-4">
                <Mail className="mt-1 size-4 text-glacier-deep" strokeWidth={1.5} aria-hidden />
                <a href={`mailto:${SITE.email}`} className="inline-flex min-h-10 items-center rounded-[var(--radius-xs)] hover:text-glacier-deep">
                  {SITE.email}
                </a>
              </li>
              <li className="flex items-start gap-4">
                <MapPin className="mt-1 size-4 text-glacier-deep" strokeWidth={1.5} aria-hidden />
                <address className="not-italic">{SITE.address.join(', ')}</address>
              </li>
            </ul>
            <p className="mt-8 text-sm text-muted">{SITE.season}</p>
          </div>
          <ContactForm />
        </div>
      </Section>
      <Section tone="surface" labelledBy="arrive-h">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-20">
          <ValleyMap className="rounded-[var(--radius-xs)]" />
          <div>
            <SectionHeading id="arrive-h" eyebrow="Getting here" title="Where the road ends" />
            <div className="mt-8 grid gap-6">
              {CONTACT.arrival.map((a) => (
                <div key={a.title} className="border-t border-line pt-4">
                  <h3 className="font-display text-[22px]">{a.title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-muted">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Section>
      <Section labelledBy="faq-h">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
          <SectionHeading id="faq-h" eyebrow="Questions" title="Before you come" />
          <Accordion items={FAQ} />
        </div>
      </Section>
    </>
  )
}

function ContactForm() {
  const [form, setForm] = useState({ name: '', email: '', subject: CONTACT.subjects[0], message: '' })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<{ loading: boolean; error?: string; done?: string }>({ loading: false })
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
  }
  return (
    <form
      noValidate
      className="grid gap-8 border border-line bg-surface p-6 md:p-10"
      onSubmit={async (e) => {
        e.preventDefault()
        const errs = validateContact(form, CONTACT.subjects)
        setErrors(errs)
        if (Object.keys(errs).length) return setStatus({ loading: false, error: 'Please check the highlighted fields.' })
        setStatus({ loading: true })
        const res = await postJson<{ reference: string }>('/api/contact', form)
        if (!res.ok) {
          setErrors(res.fieldErrors ?? {})
          return setStatus({ loading: false, error: res.error })
        }
        setStatus({ loading: false, done: `Thank you, ${form.name.split(' ')[0]}. We will reply to ${form.email} shortly. Reference ${res.data.reference}.` })
        setForm({ name: '', email: '', subject: CONTACT.subjects[0], message: '' })
      }}
    >
      <div className="grid gap-8 md:grid-cols-2">
        <Field label="Name" error={errors.name}>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" />
        </Field>
      </div>
      <Field label="Subject" error={errors.subject}>
        <Select value={form.subject} onChange={(e) => set('subject', e.target.value)}>
          {CONTACT.subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </Field>
      <Field label="Message" error={errors.message}>
        <Textarea rows={5} value={form.message} onChange={(e) => set('message', e.target.value)} />
      </Field>
      {status.error && <FormMessage tone="error">{status.error}</FormMessage>}
      {status.done && <FormMessage tone="success">{status.done}</FormMessage>}
      <Button type="submit" size="lg" loading={status.loading} className="justify-self-start">
        Send message
      </Button>
    </form>
  )
}
