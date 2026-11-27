import { Link } from 'react-router'

import { FOOTER, NAV, SITE } from '@shared/content'
import { Container } from './Section'
import { Logo } from './Logo'
import { NewsletterForm } from './NewsletterForm'

const link = 'inline-flex min-h-10 items-center rounded-[var(--radius-xs)] text-white/75 transition-colors hover:text-white md:min-h-0'

export function Footer() {
  return (
    <footer className="on-dark bg-dusk text-white">
      <Container className="grid gap-14 py-16 md:grid-cols-[1.3fr_1fr_1fr] md:gap-10 md:py-24">
        <div className="max-w-md">
          <Logo full className="!text-[34px]" />
          <h2 className="mt-10 font-display text-[28px]">{FOOTER.newsletterTitle}</h2>
          <p className="mt-2 text-[15px] text-white/75">{FOOTER.newsletterBody}</p>
          <NewsletterForm className="mt-6" />
        </div>
        <nav aria-label="Footer">
          <p className="caps text-white/60">Explore</p>
          <ul className="mt-5 grid gap-0 text-[15px] md:gap-2.5">
            {NAV.links.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={link}>
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/styleguide" className={link}>
                Style guide
              </Link>
            </li>
            <li>
              <Link to="/admin" className={link}>
                Management
              </Link>
            </li>
          </ul>
        </nav>
        <div className="flex flex-col gap-8 text-[15px]">
          <div>
            <p className="caps text-white/60">Find us</p>
            <address className="mt-5 not-italic text-white/75">
              {SITE.address.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </address>
          </div>
          <div>
            <p className="caps text-white/60">Reception</p>
            <p className="mt-5 flex flex-col">
              <a href={SITE.phoneHref} className={link}>
                {SITE.phone}
              </a>
              <a href={`mailto:${SITE.email}`} className={link}>
                {SITE.email}
              </a>
            </p>
            <p className="mt-2 text-white/60">{SITE.hours}</p>
          </div>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-sm text-white/60 md:flex-row md:items-center md:justify-between">
          <p>{FOOTER.legal}</p>
          <ul className="flex gap-6">
            {SITE.socials.map((s) => (
              <li key={s.label}>
                <a href={s.href} target="_blank" rel="noreferrer" className={link}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </div>
    </footer>
  )
}
