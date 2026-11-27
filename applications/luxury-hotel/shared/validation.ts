// Field checks shared by the forms (instant feedback) and the Worker (the
// source of truth). Each returns a map of field name to message; empty = valid.

import { EXPERIENCES, ROOMS, TREATMENTS, VENUES } from './content'
import { addDays, nightsBetween, parseISO, todayISO, weekday } from './dates'

export type FieldErrors = Record<string, string>

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE = /^\+?[\d\s()-]{7,20}$/

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : NaN)

function checkName(errors: FieldErrors, body: Record<string, unknown>) {
  const name = str(body.name)
  if (!name) errors.name = 'Tell us your name.'
  else if (name.length > 80) errors.name = 'Keep the name under 80 characters.'
}

function checkEmail(errors: FieldErrors, body: Record<string, unknown>) {
  const email = str(body.email)
  if (!email) errors.email = 'Add an email so we can confirm.'
  else if (!EMAIL.test(email)) errors.email = 'That email address does not look right.'
}

/** A date from today (yesterday allowed for time zones) up to two years out. */
function checkFutureDate(errors: FieldErrors, key: string, value: unknown, label: string) {
  const iso = str(value)
  if (!iso) {
    errors[key] = `Choose a ${label}.`
    return false
  }
  if (!parseISO(iso)) {
    errors[key] = `That ${label} is not a real date.`
    return false
  }
  const today = todayISO()
  if (iso < addDays(today, -1)) {
    errors[key] = `The ${label} has already passed.`
    return false
  }
  if (iso > addDays(today, 730)) {
    errors[key] = 'We take bookings up to two years ahead.'
    return false
  }
  return true
}

export function validateStay(body: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {}
  const okIn = checkFutureDate(errors, 'checkIn', body.checkIn, 'arrival date')
  const checkOut = str(body.checkOut)
  if (!checkOut) errors.checkOut = 'Choose a departure date.'
  else if (!parseISO(checkOut)) errors.checkOut = 'That departure date is not a real date.'
  else if (okIn) {
    const nights = nightsBetween(str(body.checkIn), checkOut)
    if (nights < 1) errors.checkOut = 'Departure must be after arrival.'
    else if (nights > 28) errors.checkOut = 'For stays longer than 28 nights, please contact us.'
  }
  const adults = int(body.adults)
  const children = int(body.children ?? 0)
  if (!(adults >= 1 && adults <= 6)) errors.adults = 'Between 1 and 6 adults.'
  if (!(children >= 0 && children <= 4)) errors.children = 'Up to 4 children.'
  return errors
}

export function validateBooking(body: Record<string, unknown>): FieldErrors {
  const errors = validateStay(body)
  const room = ROOMS.find((r) => r.slug === body.room)
  if (!room) errors.room = 'Choose a room.'
  else {
    const guests = int(body.adults) + (int(body.children ?? 0) || 0)
    if (guests > room.maxGuests) errors.room = `The ${room.name} sleeps up to ${room.maxGuests}.`
  }
  if (body.rate !== 'flexible' && body.rate !== 'advance') errors.rate = 'Choose a rate.'
  checkName(errors, body)
  checkEmail(errors, body)
  const phone = str(body.phone)
  if (phone && !PHONE.test(phone)) errors.phone = 'Use digits, spaces and an optional +.'
  if (str(body.requests).length > 600) errors.requests = 'Keep requests under 600 characters.'
  if (body.terms !== true) errors.terms = 'Please accept the booking conditions.'
  return errors
}

export function validateTable(body: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {}
  const venue = VENUES.find((v) => v.id === body.venue)
  if (!venue) errors.venue = 'Choose a restaurant.'
  const okDate = checkFutureDate(errors, 'date', body.date, 'date')
  if (venue && okDate && venue.closedDays.includes(weekday(str(body.date)))) {
    errors.date = `${venue.name} is closed on that day. ${venue.hours}.`
  }
  if (venue && !venue.times.includes(str(body.time))) errors.time = 'Choose a time.'
  const party = int(body.party)
  if (!(party >= 1 && party <= 10)) errors.party = 'Tables are for 1 to 10 guests; for more, contact us.'
  checkName(errors, body)
  checkEmail(errors, body)
  if (str(body.notes).length > 400) errors.notes = 'Keep notes under 400 characters.'
  return errors
}

export function validateExperience(body: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {}
  if (!EXPERIENCES.some((e) => e.id === body.experience)) errors.experience = 'Choose an experience.'
  checkFutureDate(errors, 'date', body.date, 'date')
  const guests = int(body.guests)
  if (!(guests >= 1 && guests <= 20)) errors.guests = 'Between 1 and 20 guests.'
  checkName(errors, body)
  checkEmail(errors, body)
  if (str(body.notes).length > 400) errors.notes = 'Keep notes under 400 characters.'
  return errors
}

export function validateTreatment(body: Record<string, unknown>, times: string[]): FieldErrors {
  const errors: FieldErrors = {}
  if (!TREATMENTS.some((t) => t.id === body.treatment)) errors.treatment = 'Choose a treatment.'
  checkFutureDate(errors, 'date', body.date, 'date')
  if (!times.includes(str(body.time))) errors.time = 'Choose a time.'
  checkName(errors, body)
  checkEmail(errors, body)
  return errors
}

export function validateContact(body: Record<string, unknown>, subjects: string[]): FieldErrors {
  const errors: FieldErrors = {}
  checkName(errors, body)
  checkEmail(errors, body)
  if (!subjects.includes(str(body.subject))) errors.subject = 'Choose a subject.'
  const message = str(body.message)
  if (message.length < 10) errors.message = 'Tell us a little more (at least 10 characters).'
  else if (message.length > 2000) errors.message = 'Keep the message under 2,000 characters.'
  return errors
}

export function validateSubscribe(body: Record<string, unknown>): FieldErrors {
  const errors: FieldErrors = {}
  checkEmail(errors, body)
  return errors
}
