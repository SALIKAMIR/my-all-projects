import { OfferCard } from '../components/OfferCard'
import { PageHero } from '../components/PageHero'
import { Reveal } from '../components/Reveal'
import { Section } from '../components/Section'
import { Tilt } from '../components/Tilt'
import { OFFERS } from '@shared/content'
import { useDocumentTitle } from '../lib/useDocumentTitle'

export function Offers() {
  useDocumentTitle('Offers')
  return (
    <>
      <PageHero image="poolTerrace" eyebrow="Offers" title={['Reasons to stay', 'a little longer']} intro="Packages for every season. Each code applies on the booking page, and every one includes breakfast." position="50% 35%" />
      <Section labelledBy="offers-h">
        <h2 id="offers-h" className="sr-only">
          Current offers
        </h2>
        <div className="grid gap-20 md:gap-28">
          {OFFERS.map((o, i) => (
            <Reveal key={o.code}>
              <div className={i % 2 ? 'md:[&>article>div:first-child]:order-2' : ''}>
                <Tilt max={2.5} glare={false}>
                  <OfferCard offer={o} layout="row" />
                </Tilt>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>
    </>
  )
}
