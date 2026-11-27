// Calendar dates as 'YYYY-MM-DD' strings, computed in UTC so a stay means the
// same nights in the browser and in the Worker.

export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function parseISO(iso: string): Date | null {
  if (!ISO_DATE.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null
}

export function toISO(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function todayISO(now = new Date()) {
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())))
}

export function addDays(iso: string, days: number) {
  const d = parseISO(iso)
  if (!d) return iso
  d.setUTCDate(d.getUTCDate() + days)
  return toISO(d)
}

export function nightsBetween(from: string, to: string) {
  const a = parseISO(from)
  const b = parseISO(to)
  if (!a || !b) return 0
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

/** Every night of a stay, as ISO dates (the check-out day is not a night). */
export function eachNight(from: string, to: string) {
  const out: string[] = []
  for (let i = 0; i < nightsBetween(from, to); i++) out.push(addDays(from, i))
  return out
}

export function weekday(iso: string) {
  return parseISO(iso)?.getUTCDay() ?? -1
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "Fri 12 Dec" */
export function formatShort(iso: string) {
  const d = parseISO(iso)
  if (!d) return ''
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** "12 Dec 2026" */
export function formatLong(iso: string) {
  const d = parseISO(iso)
  if (!d) return ''
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** "12 – 15 Dec" or "29 Dec – 2 Jan" */
export function formatRange(from: string, to: string) {
  const a = parseISO(from)
  const b = parseISO(to)
  if (!a || !b) return ''
  const sameMonth = a.getUTCMonth() === b.getUTCMonth()
  return sameMonth
    ? `${a.getUTCDate()} – ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`
    : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} – ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}`
}
