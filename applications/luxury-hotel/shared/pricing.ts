import { OFFERS, RATES, ROOMS, SITE, SOLD_OUT, type Offer } from './content'
import { eachNight, nightsBetween } from './dates'

export type RateId = (typeof RATES)[number]['id']

/** Nights of the stay this room cannot be sold for (MM-DD windows wrap the year end). */
export function soldOutNights(roomSlug: string, checkIn: string, checkOut: string) {
  const windows = SOLD_OUT.filter((w) => w.room === roomSlug)
  if (!windows.length) return []
  return eachNight(checkIn, checkOut).filter((night) => {
    const md = night.slice(5)
    return windows.some((w) => (w.from <= w.to ? md >= w.from && md <= w.to : md >= w.from || md <= w.to))
  })
}

export function isAvailable(roomSlug: string, checkIn: string, checkOut: string) {
  return soldOutNights(roomSlug, checkIn, checkOut).length === 0
}

export function findOffer(code: string | undefined | null): Offer | undefined {
  if (!code) return undefined
  return OFFERS.find((o) => o.code === code.trim().toUpperCase())
}

export type Quote = {
  nights: number
  nightly: number
  room: number
  rateSaving: number
  offerSaving: number
  cityTax: number
  total: number
  offer?: Offer
  offerError?: string
}

/** The price of a stay in CHF, rounded to whole francs except the city tax. */
export function quoteStay(input: {
  room: string
  checkIn: string
  checkOut: string
  adults: number
  rate: RateId
  offer?: string | null
}): Quote | null {
  const room = ROOMS.find((r) => r.slug === input.room)
  const rate = RATES.find((r) => r.id === input.rate)
  const nights = nightsBetween(input.checkIn, input.checkOut)
  if (!room || !rate || nights <= 0) return null
  const base = room.price * nights
  const rateSaving = Math.round(base * (1 - rate.factor))
  let offerSaving = 0
  let offerError: string | undefined
  const offer = findOffer(input.offer)
  if (input.offer && !offer) offerError = 'We do not recognise that code.'
  if (offer) {
    if (nights < offer.minNights) {
      offerError = `${offer.name} needs at least ${offer.minNights} nights.`
    } else {
      const afterRate = base - rateSaving
      const free = offer.freeEvery ? Math.floor(nights / offer.freeEvery) * room.price * rate.factor : 0
      offerSaving = Math.round(free + (afterRate - free) * offer.discount)
    }
  }
  const cityTax = Math.round(SITE.cityTaxPerAdultNight * Math.max(1, input.adults) * nights * 100) / 100
  const roomTotal = base - rateSaving - offerSaving
  return {
    nights,
    nightly: room.price,
    room: base,
    rateSaving,
    offerSaving,
    cityTax,
    total: Math.round((roomTotal + cityTax) * 100) / 100,
    offer: offer && !offerError ? offer : undefined,
    offerError,
  }
}
