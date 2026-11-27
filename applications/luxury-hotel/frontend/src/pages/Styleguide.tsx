import { Mail, RotateCcw, SearchX } from 'lucide-react'
import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'

import { Accordion } from '../components/Accordion'
import { Badge, type BadgeTone } from '../components/Badge'
import { BookingBar } from '../components/BookingBar'
import { ArrowButton, ArrowLink, Button, IconButton, TextLink, type ButtonSize, type ButtonVariant } from '../components/Button'
import { Calendar, type Range } from '../components/Calendar'
import { Chip } from '../components/Chip'
import { CurrencySwitch } from '../components/CurrencySwitch'
import { DateField, DateRangeField } from '../components/DateField'
import { EmptyState } from '../components/EmptyState'
import { ExperienceCard } from '../components/ExperienceCard'
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from '../components/Field'
import { Frame, FrameTitle } from '../components/Frame'
import { Listbox } from '../components/Listbox'
import { Logo } from '../components/Logo'
import { Modal } from '../components/Modal'
import { Nav, StickyNav } from '../components/Nav'
import { OfferCard } from '../components/OfferCard'
import { Quote } from '../components/Quote'
import { RoomCard } from '../components/RoomCard'
import { Container, SectionHeading } from '../components/Section'
import { Segmented } from '../components/Segmented'
import { Stat } from '../components/Stat'
import { Stepper } from '../components/Stepper'
import { TimeChips } from '../components/TimeChips'
import { useToast } from '../components/Toast'
import { ValleyMap } from '../components/ValleyMap'
import { EXPERIENCES, FAQ, OFFERS, ROOM_TYPES, ROOMS, TESTIMONIALS } from '@shared/content'
import { cx } from '../lib/cx'
import { useDocumentTitle } from '../lib/useDocumentTitle'

// Mirrors @theme in src/styles.css.
const COLORS = [
  { name: 'Snow', token: '--color-snow', hex: '#f4f5f3', use: 'Page background' },
  { name: 'Surface', token: '--color-surface', hex: '#fbfbfa', use: 'Cards, forms, popovers' },
  { name: 'Frost', token: '--color-frost', hex: '#e6eaec', use: 'Image wells, hover fill' },
  { name: 'Line', token: '--color-line', hex: '#d8dde0', use: 'Hairlines' },
  { name: 'Line strong', token: '--color-line-strong', hex: '#b4bdc3', use: 'Inputs, chips' },
  { name: 'Ink', token: '--color-ink', hex: '#1d252c', use: 'Text, solid buttons' },
  { name: 'Ink 2', token: '--color-ink-2', hex: '#2e3943', use: 'Solid button hover' },
  { name: 'Muted', token: '--color-muted', hex: '#55616b', use: 'Secondary text (AA on snow)' },
  { name: 'Faint', token: '--color-faint', hex: '#8a949c', use: 'Placeholders, decoration only' },
  { name: 'Glacier', token: '--color-glacier', hex: '#8fa6b5', use: 'Brand fill, never body text' },
  { name: 'Glacier deep', token: '--color-glacier-deep', hex: '#3d5b70', use: 'Eyebrows, links, focus ring' },
  { name: 'Glacier soft', token: '--color-glacier-soft', hex: '#e2eaef', use: 'Tinted bands, ranges' },
  { name: 'Dusk', token: '--color-dusk', hex: '#1f272e', use: 'Dining band, footer, menu' },
  { name: 'Mist', token: '--color-mist', hex: '#c3ccd2', use: 'Light rules on dusk' },
  { name: 'Success', token: '--color-success', hex: '#3c6a50', use: 'Confirmations' },
  { name: 'Danger', token: '--color-danger', hex: '#a33f2e', use: 'Errors, sold out' },
  { name: 'Scrim', token: '--color-scrim', hex: '#10161b', use: 'Overlays, photo shade' },
]

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const TYPE = [
  { name: 'Hero', cls: 'font-display-italic text-hero', spec: 'Newsreader italic 600 · clamp(2.6rem → 6.4rem) / 1.04', sample: 'Above the Valley' },
  { name: 'Display', cls: 'font-display text-display', spec: 'Newsreader 400 · clamp(2.4rem → 4.5rem) / 1.06', sample: 'Two kitchens and a cellar' },
  { name: 'Title', cls: 'font-display text-title', spec: 'Newsreader 400 · clamp(1.75rem → 2.6rem) / 1.12', sample: 'Choose a room' },
  { name: 'Heading', cls: 'font-display text-[26px] leading-tight', spec: 'Newsreader 400 · 26px', sample: 'Panorama Suite' },
  { name: 'Lead', cls: 'text-[17px] leading-relaxed', spec: 'Outfit 300 · 17px / 1.65', sample: 'Forty-two rooms, one valley, and nothing between you and the mountains.' },
  { name: 'Body', cls: 'text-[15px]', spec: 'Outfit 300 · 15–16px / 1.6', sample: 'Check-in from 15:00, check-out by 11:00.' },
  { name: 'Eyebrow', cls: 'eyebrow', spec: 'Outfit 400 · 13px · caps · 0.06em', sample: 'Menu · Contacts · Booking' },
  { name: 'Caps', cls: 'caps', spec: 'Outfit 400 · 12px · caps · 0.14em', sample: 'Rooms & suites' },
]

const SPACING = [4, 8, 12, 16, 24, 32, 54, 63, 80, 112]
const RADII = [
  { name: 'xs', value: '2px', use: 'Buttons, inputs, photos' },
  { name: 'sm', value: '4px', use: 'Popovers, dialogs' },
  { name: 'md', value: '8px', use: 'Mobile sheets' },
  { name: 'full', value: '9999px', use: 'Chips, steppers, icon buttons' },
]
const SHADOWS = [
  { name: 'card', use: 'Booking cards' },
  { name: 'float', use: 'Popovers, dialogs, toasts' },
  { name: 'frame', use: 'The hero frame' },
]
const MOTION = [
  { name: 'rise', token: '--animate-rise', spec: '1400ms ease-out-soft, blur 6px → 0', cls: 'animate-rise' },
  { name: 'fade-up', token: '--animate-fade-up', spec: '700ms ease-out-soft, 14px', cls: 'animate-fade-up' },
  { name: 'drift', token: '--animate-drift', spec: '24s ease-in-out-soft, alternate', cls: 'animate-drift' },
  { name: 'shimmer', token: '--animate-shimmer', spec: '1.4s linear (loading)', cls: 'skeleton' },
]

function Block({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-line py-14">
      <div className="mb-8 flex flex-col gap-2">
        <h2 id={id} className="font-display text-title">
          {title}
        </h2>
        {note && <p className="max-w-2xl text-[15px] text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function State({ label, children, dark }: { label: string; children: ReactNode; dark?: boolean }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="caps !text-[10px] text-muted">{label}</span>
      <div className={cx(dark && 'bg-dusk p-3')}>{children}</div>
    </div>
  )
}

const STATES = ['default', 'hover', 'focus', 'pressed', 'disabled', 'loading'] as const

export function Styleguide() {
  useDocumentTitle('Style guide')
  const toast = useToast()
  const [replay, setReplay] = useState(0)
  const [modal, setModal] = useState(false)
  const [seg, setSeg] = useState('winter')
  const [range, setRange] = useState<Range>({ from: null, to: null })
  const [single, setSingle] = useState<string | null>(null)
  const [type, setType] = useState<(typeof ROOM_TYPES)[number]['value']>('suite')
  const [guests, setGuests] = useState(2)
  const [time, setTime] = useState<string | null>('19:30')
  const [chip, setChip] = useState(true)

  return (
    <>
      <StickyNav after={0.3} />
      <div className="on-dark bg-dusk text-white">
        <Nav />
      </div>
      <Container className="py-16">
        <p className="caps text-glacier-deep">Design system</p>
        <h1 className="mt-4 font-display text-display">Aurelle Heights style guide</h1>
        <p className="mt-5 max-w-2xl text-[17px] text-muted">
          Every token and component the site uses, drawn with the real components. Hover, focus and pressed states are pinned with a <code className="text-ink">data-force</code> attribute on the component itself.
        </p>

        <Block id="sg-colour" title="Colour" note="Text-bearing tokens pass WCAG AA on snow. Glacier is the reference’s blue and is kept for fills and large display type; its deep shade carries text.">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {COLORS.map((c) => (
              <li key={c.token} className="border border-line bg-surface">
                <div className="h-20 border-b border-line" style={{ background: c.hex }} />
                <div className="p-3">
                  <p className="text-[15px] text-ink">{c.name}</p>
                  <p className="text-sm text-muted tabular-nums">{c.hex}</p>
                  <p className="mt-1 text-xs text-muted">{c.use}</p>
                  <p className="mt-1 text-xs text-muted tabular-nums">{contrast(c.hex, '#f4f5f3').toFixed(1)}:1 on snow</p>
                </div>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="sg-type" title="Type" note="Newsreader for display (its 72pt optical size), Outfit for interface and body, both from Google Fonts.">
          <ul className="grid gap-8">
            {TYPE.map((t) => (
              <li key={t.name} className="grid gap-2 md:grid-cols-[200px_1fr] md:items-baseline">
                <div>
                  <p className="text-[15px] text-ink">{t.name}</p>
                  <p className="text-xs text-muted">{t.spec}</p>
                </div>
                <p className={cx(t.cls, 'min-w-0 break-words')}>{t.sample}</p>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="sg-space" title="Spacing, radii and shadows" note="54px and 63px come from the reference: the booking bar's field gap and the frame's side gutter.">
          <div className="grid gap-12 lg:grid-cols-3">
            <ul className="grid gap-2">
              {SPACING.map((s) => (
                <li key={s} className="flex items-center gap-4 text-sm text-muted tabular-nums">
                  <span className="w-12">{s}px</span>
                  <span className="h-3 bg-glacier" style={{ width: s * 2 }} />
                </li>
              ))}
            </ul>
            <ul className="grid grid-cols-2 gap-4">
              {RADII.map((r) => (
                <li key={r.name} className="flex flex-col gap-2">
                  <span className="h-16 border border-line-strong bg-surface" style={{ borderRadius: r.value }} />
                  <span className="text-[15px]">
                    {r.name} · {r.value}
                  </span>
                  <span className="text-xs text-muted">{r.use}</span>
                </li>
              ))}
            </ul>
            <ul className="grid gap-6">
              {SHADOWS.map((s) => (
                <li key={s.name} className="flex items-center gap-5">
                  <span className="size-16 shrink-0 bg-surface" style={{ boxShadow: `var(--shadow-${s.name})` }} />
                  <span>
                    <span className="block text-[15px]">--shadow-{s.name}</span>
                    <span className="text-xs text-muted">{s.use}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Block>

        <Block id="sg-motion" title="Motion" note="Durations: fast 160ms, base 280ms, slow 700ms, hero 1400ms. With reduced motion, movement stops and the hero no longer pins or expands.">
          <Button variant="outline" size="sm" icon={<RotateCcw className="size-4" strokeWidth={1.5} />} onClick={() => setReplay((n) => n + 1)}>
            Replay
          </Button>
          <ul key={replay} className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {MOTION.map((m) => (
              <li key={m.name} className="border border-line bg-surface p-5">
                <div className="flex h-24 items-center justify-center overflow-hidden bg-frost">
                  <span className={cx('block h-12 w-20 bg-glacier', m.cls)} />
                </div>
                <p className="mt-4 text-[15px]">{m.name}</p>
                <p className="text-xs text-muted">
                  {m.token} · {m.spec}
                </p>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="sg-buttons" title="Buttons and links">
          <div className="grid gap-10">
            {(['solid', 'outline', 'ghost', 'light', 'glass'] as ButtonVariant[]).map((v) => (
              <div key={v}>
                <p className="mb-3 text-[15px] capitalize">{v}</p>
                <div className={cx('flex flex-wrap gap-6', (v === 'light' || v === 'glass') && 'on-dark bg-[url(/images/hero.webp)] bg-cover bg-center p-5')}>
                  {STATES.map((s) => (
                    <State key={s} label={s}>
                      <Button variant={v} force={s === 'hover' || s === 'focus' || s === 'pressed' ? s : undefined} disabled={s === 'disabled'} loading={s === 'loading'}>
                        Book a stay
                      </Button>
                    </State>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-6">
              {(['sm', 'md', 'lg'] as ButtonSize[]).map((s) => (
                <State key={s} label={`size ${s}`}>
                  <Button size={s}>Reserve</Button>
                </State>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-8">
              <State label="arrow link">
                <ArrowLink to="/rooms">All rooms</ArrowLink>
              </State>
              <State label="arrow hover">
                <ArrowLink to="/rooms" force="hover">
                  All rooms
                </ArrowLink>
              </State>
              <State label="arrow focus">
                <ArrowLink to="/rooms" force="focus">
                  All rooms
                </ArrowLink>
              </State>
              <State label="arrow loading">
                <ArrowButton loading>Subscribe</ArrowButton>
              </State>
              <State label="arrow light" dark>
                <ArrowButton tone="light">Booking</ArrowButton>
              </State>
              <State label="text link">
                <p className="text-[15px]">
                  Write to <TextLink href="mailto:stay@aurelleheights.ch">stay@aurelleheights.ch</TextLink>
                </p>
              </State>
              <State label="icon">
                <IconButton aria-label="Email us" className="border border-line-strong">
                  <Mail className="size-4" strokeWidth={1.5} />
                </IconButton>
              </State>
              <State label="icon hover">
                <IconButton aria-label="Email us, hover" force="hover" className="border border-line-strong">
                  <Mail className="size-4" strokeWidth={1.5} />
                </IconButton>
              </State>
              <State label="icon ink">
                <IconButton aria-label="Email us, ink" tone="ink">
                  <Mail className="size-4" strokeWidth={1.5} />
                </IconButton>
              </State>
              <State label="icon disabled">
                <IconButton aria-label="Email us, disabled" disabled className="border border-line-strong">
                  <Mail className="size-4" strokeWidth={1.5} />
                </IconButton>
              </State>
            </div>
          </div>
        </Block>

        <Block id="sg-forms" title="Form controls" note="Hairline fields on light surfaces. Errors carry an icon and text, never colour alone.">
          <div className="grid gap-10 md:grid-cols-3">
            <Field label="Default">
              <Input placeholder="Your name" />
            </Field>
            <Field label="Hover">
              <Input placeholder="Your name" force="hover" />
            </Field>
            <Field label="Focus">
              <Input defaultValue="Clara Rossi" force="focus" />
            </Field>
            <Field label="Disabled">
              <Input defaultValue="Clara Rossi" disabled />
            </Field>
            <Field label="Error" error="That email address does not look right.">
              <Input defaultValue="clara@" />
            </Field>
            <Field label="With hint" optional hint="For the driver, if you would like a transfer">
              <Input type="tel" />
            </Field>
            <Field label="Select">
              <Select defaultValue="Dining">
                <option>A reservation</option>
                <option>Dining</option>
              </Select>
            </Field>
            <Field label="Textarea" className="md:col-span-2">
              <Textarea rows={2} placeholder="Allergies, a cot, a celebration" />
            </Field>
            <Checkbox label="I accept the booking conditions" defaultChecked />
            <Checkbox label="Unchecked" />
            <Checkbox label="With error" error="Please accept the booking conditions." />
            <DateRangeField value={range} onChange={setRange} />
            <DateField value={single} onChange={setSingle} />
            <DateField label="Date with error" value={null} onChange={() => {}} error="Lumière is closed on that day." />
            <Stepper label="Guests" value={guests} min={1} max={6} onChange={setGuests} />
            <div className="md:col-span-2">
              <TimeChips times={['19:00', '19:30', '20:00', '20:30', '21:00']} value={time} onChange={setTime} disabled={(t) => t === '21:00'} />
            </div>
            <div className="flex flex-col gap-3">
              <FormMessage tone="success">Table booked. Reference TB-4K2P9Q.</FormMessage>
              <FormMessage tone="error">We could not reach the server.</FormMessage>
            </div>
          </div>
        </Block>

        <Block id="sg-select" title="Choosers">
          <div className="grid gap-10 lg:grid-cols-[auto_1fr]">
            <div className="flex flex-col gap-8">
              <div className="flex flex-wrap gap-2">
                <Chip pressed={chip} onClick={() => setChip(!chip)}>
                  Pressed (toggle)
                </Chip>
                <Chip pressed={false}>Default</Chip>
                <Chip pressed={false} force="hover">
                  Hover
                </Chip>
                <Chip pressed={false} force="focus">
                  Focus
                </Chip>
                <Chip pressed={false} disabled>
                  Disabled
                </Chip>
              </div>
              <Segmented
                label="Season"
                value={seg}
                onChange={setSeg}
                options={[
                  { value: 'winter', label: 'Winter' },
                  { value: 'summer', label: 'Summer' },
                  { value: 'all', label: 'All seasons' },
                ]}
              />
              <CurrencySwitch tone="ink" />
              <div className="w-64 bg-surface shadow-[var(--shadow-float)]">
                <Listbox label="Room type" options={ROOM_TYPES} value={type} onChange={setType} />
              </div>
              <div className="flex flex-wrap gap-2">
                {(['neutral', 'glacier', 'success', 'danger'] as BadgeTone[]).map((t) => (
                  <Badge key={t} tone={t}>
                    {t}
                  </Badge>
                ))}
                <span className="bg-dusk p-1">
                  <Badge tone="glass">glass</Badge>
                </span>
              </div>
            </div>
            <div className="max-w-[680px] border border-line bg-surface p-6">
              <Calendar mode="range" value={range} onChange={setRange} isDisabled={(iso) => iso.endsWith('-25')} />
            </div>
          </div>
        </Block>

        <Block id="sg-bar" title="Frame, nav and booking bar" note="The reference's signature: a framed photo over the same scene, the nav with hairline dividers and the smoked-glass booking bar. Try the bar: submit without dates to see its error.">
          <Frame image="hero" height="page" position="50% 22%" zoom={1.2} origin="50% 40%">
            <Nav />
            <div className="flex flex-1 flex-col items-center px-4 pt-10">
              <FrameTitle as="h2" lines={['Explore the frame']} className="!text-[clamp(2.2rem,1rem+3.6vw,4.4rem)]" />
            </div>
            <BookingBar className="mx-3 mb-3 md:mx-[54px] md:mb-[43px]" />
          </Frame>
          <div className="mt-6 flex flex-wrap items-center gap-8">
            <Logo />
            <Logo full />
          </div>
        </Block>

        <Block id="sg-cards" title="Cards and content">
          <div className="grid gap-10 md:grid-cols-3">
            <RoomCard room={ROOMS[1]} ratio="4/3" />
            <ExperienceCard item={EXPERIENCES[0]} />
            <OfferCard offer={OFFERS[1]} />
          </div>
          <div className="mt-14 grid gap-10 md:grid-cols-[1fr_1fr]">
            <div className="grid grid-cols-2 gap-6">
              <Stat value="1,850" label="metres above the sea" />
              <Stat value="42" label="rooms and suites" />
            </div>
            <Quote {...TESTIMONIALS[1]} size="md" />
          </div>
          <div className="mt-14 grid gap-10 md:grid-cols-2">
            <SectionHeading eyebrow="Eyebrow" title="Section heading" intro="An optional intro paragraph under the title." />
            <Accordion items={FAQ.slice(0, 3)} />
          </div>
          <div className="mt-14 grid gap-10 md:grid-cols-2">
            <EmptyState icon={<SearchX className="size-6" strokeWidth={1.5} />} title="Empty state" action={<Button variant="outline">Clear filters</Button>}>
              Shown when a filter or a list has nothing in it.
            </EmptyState>
            <div className="grid gap-3" aria-label="Loading state">
              <p className="caps text-muted">Loading skeleton</p>
              <div className="skeleton h-40" />
              <div className="skeleton h-6 w-2/3" />
              <div className="skeleton h-6 w-1/2" />
            </div>
          </div>
          <ValleyMap className="mt-14 max-w-xl" />
        </Block>

        <Block id="sg-overlays" title="Overlays" note="Dialogs trap Tab, close on Esc or the scrim, and return focus to what opened them. The menu is the same; open it from the nav above.">
          <div className="flex flex-wrap gap-4">
            <Button onClick={() => setModal(true)}>Open a dialog</Button>
            <Button variant="outline" onClick={() => toast('A toast: polite, three seconds')}>
              Show a toast
            </Button>
          </div>
          <Modal open={modal} onClose={() => setModal(false)} title="Cancel this reservation?" description="Panorama Suite, 12 – 15 Feb">
            <p className="text-[15px] text-muted">It is free to cancel. We will send a confirmation by email.</p>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setModal(false)}>
                Keep it
              </Button>
              <Button onClick={() => setModal(false)}>Cancel reservation</Button>
            </div>
          </Modal>
          <motion.div className="mt-8 inline-flex rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-[var(--shadow-float)]">Toast, as drawn</motion.div>
        </Block>
      </Container>
    </>
  )
}
