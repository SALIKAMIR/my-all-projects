import { BarChart3, BedDouble, CalendarDays, ChevronLeft, ChevronRight, LayoutDashboard, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { Aurora, Grain, Marquee } from '../components/Atmosphere'
import { BookingBar } from '../components/BookingBar'
import { ArrowLink, IconButton } from '../components/Button'
import { Counter } from '../components/Counter'
import { ExperienceCard } from '../components/ExperienceCard'
import { Frame, FrameTitle } from '../components/Frame'
import { Nav, StickyNav } from '../components/Nav'
import { OfferCard } from '../components/OfferCard'
import { Photo } from '../components/Photo'
import { Reveal } from '../components/Reveal'
import { RoomCard } from '../components/RoomCard'
import { Container, Section, SectionHeading } from '../components/Section'
import { Segmented } from '../components/Segmented'
import { Stat } from '../components/Stat'
import { Tilt } from '../components/Tilt'
import { CONTACT, EXPERIENCES, HERO, INTRO, OFFERS, ROOMS, SPA, TESTIMONIALS, VENUES, type Season } from '@shared/content'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function Home() {
  useDocumentTitle()
  return (
    <>
      <StickyNav />
      <Frame image="hero" expand position="50% 22%" zoom={1.2} origin="50% 40%">
        <div className="aurora-veil opacity-60" aria-hidden />
        <Nav />
        <div className="flex flex-1 flex-col items-center px-4 pt-[58px] md:pt-[74px]">
          <p className="sr-only">{HERO.eyebrow}</p>
          <FrameTitle lines={HERO.titleLines} />
        </div>
        <BookingBar className="mx-3 mb-3 md:mx-[54px] md:mb-[43px]" />
      </Frame>
      <Intro />
      <Gallery />
      <Rooms />
      <Marquee items={['Stone Spa', 'Lumière · twelve tables', 'The Terrace', 'A cellar of 900 bottles', '1,850 metres', 'Private guiding', 'Breakfast until eleven']} />
      <Spa />
      <Dining />
      <Experiences />
      <Testimonials />
      <Offers />
      <Management />
      <Arrival />
    </>
  )
}

function Intro() {
  return (
    <Section labelledBy="intro-title">
      <div className="grid gap-12 md:grid-cols-[1.15fr_1fr] md:gap-20">
        <Reveal>
          <p className="caps mb-6 text-glacier-deep">{INTRO.eyebrow}</p>
          <h2 id="intro-title" className="font-display text-title font-normal text-balance md:text-[52px] md:leading-[1.1]">
            {INTRO.title}
          </h2>
        </Reveal>
        <Reveal delay={0.1} className="flex flex-col gap-5 text-[17px] leading-relaxed text-muted md:pt-12">
          {INTRO.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <ArrowLink to="/contact" className="mt-3 self-start">
            Plan your arrival
          </ArrowLink>
        </Reveal>
      </div>
      <div className="mt-16 grid grid-cols-2 gap-x-6 gap-y-10 md:mt-24 md:grid-cols-4 md:gap-10">
        {INTRO.stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.06}>
            <Stat value={<Counter value={s.value} />} label={s.label} />
          </Reveal>
        ))}
      </div>
    </Section>
  )
}

/** A dark, scroll-driven 3D collage: the house in three frames. */
function Gallery() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const rotateX = useTransform(scrollYProgress, [0, 0.5, 1], [7, 0, -7])
  const rotateY = useTransform(scrollYProgress, [0, 1], [-4, 4])
  const yA = useTransform(scrollYProgress, [0, 1], [46, -46])
  const yB = useTransform(scrollYProgress, [0, 1], [-34, 52])

  return (
    <section ref={ref} aria-labelledby="gallery-title" className="on-dark relative overflow-hidden bg-[#0d1418] py-20 text-white md:py-28">
      <Aurora tone="mixed" />
      <Grain />
      <Container className="relative grid items-center gap-16 lg:grid-cols-[0.86fr_1.14fr]">
        <Reveal>
          <p className="caps mb-6 text-glacier">The house in three frames</p>
          <h2 id="gallery-title" className="font-display text-display font-normal text-balance">
            Stone, glass and <span className="font-display-italic">falling snow.</span>
          </h2>
          <p className="mt-7 max-w-md text-[17px] leading-relaxed text-white/65">
            A farm, then a sanatorium, now a small hotel of stone and timber above Montvelle. The windows are the
            architecture; everything else is there to keep the weather outside and the quiet inside.
          </p>
          <dl className="mt-10 grid grid-cols-2 gap-6">
            {SPA.facilities.slice(0, 2).map((f) => (
              <div key={f.label} className="border-t border-white/15 pt-4">
                <dt className="text-[14px] text-white/55">{f.label}</dt>
                <dd className="mt-1 font-display text-[27px] leading-none">{f.value}</dd>
              </div>
            ))}
          </dl>
          <ArrowLink to="/rooms" tone="light" className="mt-10">
            Rooms and suites
          </ArrowLink>
        </Reveal>

        <div className="relative pb-12 [perspective:1400px] md:pb-16">
          <motion.div
            style={reduce ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
            className="relative overflow-hidden shadow-[var(--shadow-frame)]"
          >
            <Photo image="exterior" ratio="4/3" className="[&>img]:saturate-[0.9]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d1418]/65 via-transparent to-transparent" aria-hidden />
            <p className="caps absolute bottom-4 left-4 text-[11px] text-white/80">The house at blue hour</p>
          </motion.div>

          <motion.div style={reduce ? undefined : { y: yA }} className="absolute -bottom-2 -left-6 hidden w-[38%] md:block">
            <div className="border-[6px] border-[#0d1418] shadow-[var(--shadow-card)]">
              <Photo image="spa" ratio="3/4" />
            </div>
            <p className="caps mt-2 text-[10px] text-white/50">Stone Spa · 30 °C</p>
          </motion.div>

          <motion.div style={reduce ? undefined : { y: yB }} className="absolute -top-8 -right-4 hidden w-[30%] md:block">
            <div className="border-[6px] border-[#0d1418] shadow-[var(--shadow-card)]">
              <Photo image="dining" ratio="4/5" />
            </div>
            <p className="caps mt-2 text-[10px] text-white/50">Lumière at dusk</p>
          </motion.div>
        </div>
      </Container>
    </section>
  )
}

function Rooms() {
  return (
    <Section tone="surface" labelledBy="rooms-title">
      <SectionHeading
        id="rooms-title"
        eyebrow="Rooms & suites"
        title="Every window faces the mountains"
        intro="Five ways to stay, from a deluxe room with a balcony to a three-bedroom residence with its own host."
        action={<ArrowLink to="/rooms">All rooms and suites</ArrowLink>}
      />
      <div className="no-scrollbar -mx-5 mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-8 md:overflow-visible md:px-0">
        {ROOMS.slice(0, 3).map((room, i) => (
          <Reveal key={room.slug} delay={i * 0.08} className="w-[82%] shrink-0 snap-start md:w-auto">
            <Tilt max={5} glare={false}>
              <RoomCard room={room} />
            </Tilt>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}

function Spa() {
  return (
    <Section labelledBy="spa-title">
      <div className="grid items-center gap-12 md:grid-cols-[1.2fr_1fr] md:gap-20">
        <Reveal className="relative">
          <Photo image="spa" ratio="5/4" className="rounded-[var(--radius-xs)]" />
          <div className="absolute -right-6 -bottom-12 hidden w-[34%] border-[6px] border-snow shadow-[var(--shadow-card)] md:block">
            <Photo image="sauna" ratio="3/4" />
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <SectionHeading id="spa-title" eyebrow="Stone Spa" title="Warm water, cold air, long afternoons" intro={SPA.intro} />
          <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6">
            {SPA.facilities.map((f) => (
              <div key={f.label} className="border-t border-line pt-4">
                <dt className="text-[15px] text-muted">{f.label}</dt>
                <dd className="mt-1 font-display text-[28px]">{f.value}</dd>
              </div>
            ))}
          </dl>
          <ArrowLink to="/spa" className="mt-10">
            Treatments and booking
          </ArrowLink>
        </Reveal>
      </div>
    </Section>
  )
}

function Dining() {
  return (
    <Section tone="dusk" labelledBy="dining-title">
      <SectionHeading id="dining-title" tone="light" eyebrow="Dining" title="Two kitchens and a cellar" action={<ArrowLink to="/dining" tone="light">Reserve a table</ArrowLink>} />
      <div className="mt-14 grid gap-12 md:grid-cols-2 md:gap-10">
        {VENUES.map((v, i) => (
          <Reveal key={v.id} delay={i * 0.1} className="group">
            <Photo image={v.image} ratio="3/2" zoom className="rounded-[var(--radius-xs)]" />
            <p className="caps mt-6 text-white/70">{v.kind}</p>
            <h3 className="mt-2 font-display text-[34px]">{v.name}</h3>
            <p className="mt-3 max-w-lg text-[16px] leading-relaxed text-white/75">{v.description}</p>
            <p className="mt-4 text-[15px] text-white/90">{v.hours}</p>
          </Reveal>
        ))}
      </div>
    </Section>
  )
}

function Experiences() {
  const [season, setSeason] = useState<Season>(() => {
    const m = new Date().getMonth()
    return m >= 4 && m <= 9 ? 'summer' : 'winter'
  })
  const items = EXPERIENCES.filter((e) => e.season === season || e.season === 'all').slice(0, 3)
  return (
    <Section labelledBy="exp-title">
      <SectionHeading
        id="exp-title"
        eyebrow="Experiences"
        title="The concierge’s short list"
        action={
          <Segmented
            label="Season"
            value={season}
            onChange={setSeason}
            options={[
              { value: 'winter', label: 'Winter' },
              { value: 'summer', label: 'Summer' },
            ]}
          />
        }
      />
      <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
        <AnimatePresence mode="popLayout" initial={false}>
          {items.map((item) => (
            <motion.div key={item.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
              <Tilt max={5} glare={false}>
                <ExperienceCard item={item} />
              </Tilt>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <ArrowLink to="/experiences" className="mt-12">
        Every experience
      </ArrowLink>
    </Section>
  )
}

function Testimonials() {
  const [i, setI] = useState(0)
  const t = TESTIMONIALS[i]
  const go = (d: number) => setI((i + d + TESTIMONIALS.length) % TESTIMONIALS.length)
  return (
    <section aria-label="What guests say" className="on-dark relative overflow-hidden bg-[#111a20] py-20 text-white md:py-28">
      <Aurora />
      <Grain />
      <Container className="relative grid gap-10 md:grid-cols-[1fr_auto] md:items-end">
        <div className="min-h-[260px] max-w-4xl md:min-h-[240px]">
          <p className="caps mb-8 text-glacier">Guests write</p>
          <AnimatePresence mode="wait">
            <motion.div key={i} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.45 }}>
              <blockquote>
                <p className="font-display text-[clamp(1.65rem,1rem+1.8vw,2.85rem)] leading-[1.28] text-balance text-white/95">
                  “{t.quote}”
                </p>
                <footer className="mt-9 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px]">
                  <span className="text-white">{t.name}</span>
                  <span className="text-white/30">·</span>
                  <span className="text-white/60">{t.place}</span>
                  <span className="text-white/30">·</span>
                  <span className="text-white/45">{t.stay}</span>
                </footer>
              </blockquote>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex items-center gap-3">
          <IconButton aria-label="Previous review" onClick={() => go(-1)} tone="glass" className="border border-white/25">
            <ChevronLeft className="size-5" strokeWidth={1.25} />
          </IconButton>
          <p className="w-12 text-center text-sm text-white/50 tabular-nums" aria-live="polite">
            {i + 1} / {TESTIMONIALS.length}
          </p>
          <IconButton aria-label="Next review" onClick={() => go(1)} tone="glass" className="border border-white/25">
            <ChevronRight className="size-5" strokeWidth={1.25} />
          </IconButton>
        </div>
      </Container>
    </section>
  )
}

function Offers() {
  return (
    <Section labelledBy="offers-title">
      <SectionHeading id="offers-title" eyebrow="Offers" title="Reasons to stay a little longer" action={<ArrowLink to="/offers">All offers</ArrowLink>} />
      <div className="mt-14 grid gap-14 md:grid-cols-2 md:gap-10">
        {OFFERS.slice(0, 2).map((o, i) => (
          <Reveal key={o.code} delay={i * 0.08}>
            <OfferCard offer={o} />
          </Reveal>
        ))}
      </div>
    </Section>
  )
}

function Management() {
  const items = [
    { icon: CalendarDays, label: 'Bookings & check-in', body: 'Every arrival, departure and room night in one rack.' },
    { icon: BedDouble, label: 'Rooms & live rates', body: 'Change a nightly rate here and the website price changes with it.' },
    { icon: BarChart3, label: 'House, guests & money', body: 'Housekeeping, guest history, folios and reports.' },
  ]
  return (
    <section aria-labelledby="management-title" className="on-dark relative overflow-hidden bg-[#060a11] py-20 text-white md:py-28">
      <Aurora tone="mixed" />
      <Grain />
      <Container className="relative">
        <div className="pms-card relative overflow-hidden p-7 md:p-12">
          <span className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-glow/15 blur-3xl" aria-hidden />
          <span className="pointer-events-none absolute -bottom-28 left-1/3 size-64 rounded-full bg-glow-2/15 blur-3xl" aria-hidden />
          <div className="relative grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <p className="caps flex items-center gap-2 text-glow/85">
                <ShieldCheck className="size-3.5" strokeWidth={1.6} aria-hidden /> Staff workspace
              </p>
              <h2 id="management-title" className="mt-5 font-display text-[clamp(2rem,1.2rem+2.4vw,3.4rem)] leading-[1.08] text-balance">
                The whole hotel, <span className="font-display-italic text-white/90">behind one door.</span>
              </h2>
              <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-white/55">
                A separate, dark management workspace for the front desk, housekeeping, finance and the owner. Sign-in
                is required; staff see only the areas their role allows.
              </p>
              <Link
                to="/admin"
                className="group mt-9 inline-flex items-center gap-3 rounded-full border border-glow/35 bg-gradient-to-b from-glow/25 to-glow/10 px-6 py-3 text-[13px] font-medium tracking-[0.04em] text-glow shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_18px_40px_-18px_rgb(79_209_197/0.6)] transition hover:from-glow/35 hover:to-glow/15"
              >
                <LayoutDashboard className="size-4" strokeWidth={1.7} aria-hidden />
                Open management
                <span className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden>→</span>
              </Link>
            </div>
            <ul className="grid gap-2.5">
              {items.map((it) => (
                <li key={it.label} className="flex items-start gap-3.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-glow/20 bg-glow/10 text-glow">
                    <it.icon className="size-4" strokeWidth={1.6} aria-hidden />
                  </span>
                  <div>
                    <p className="text-[13px] text-white/90">{it.label}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-white/40">{it.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  )
}

function Arrival() {
  return (
    <div className="pb-0">
      <Frame image="exterior" height="short" position="50% 55%" dim={0.25}>
        <div className="flex flex-1 flex-col items-center justify-center px-5 text-center">
          <p className="caps mb-5 text-white/85">Getting here</p>
          <FrameTitle as="h2" lines={['Where the road ends']} className="!text-[clamp(2.4rem,1.2rem+4vw,5rem)]" />
          <ArrowLink to="/contact" tone="light" className="mt-8">
            Directions and transfers
          </ArrowLink>
        </div>
      </Frame>
      <Container className="grid gap-10 py-16 md:grid-cols-3 md:py-20">
        {CONTACT.arrival.map((a) => (
          <div key={a.title} className="border-t border-line pt-5">
            <h3 className="font-display text-[24px]">{a.title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{a.body}</p>
          </div>
        ))}
      </Container>
    </div>
  )
}
