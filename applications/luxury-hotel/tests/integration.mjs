import { randomUUID } from 'node:crypto'

const BASE = process.env.BASE_URL || 'http://localhost:5316'
let cookie = ''

function saveCookies(res) {
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  if (set.length) {
    cookie = set.map((c) => c.split(';')[0]).join('; ')
  }
}

async function req(path, init = {}) {
  const headers = { 'content-type': 'application/json', ...(init.headers || {}) }
  if (cookie) headers.cookie = cookie
  const res = await fetch(BASE + path, { ...init, headers })
  saveCookies(res)
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text }
}

const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const today = new Date().toISOString().slice(0, 10)
const checkIn = addDays(today, 60 + Math.floor(Math.random() * 500))
const checkOut = addDays(checkIn, 2)
// Lumière is closed Monday and Tuesday; pick the first open day for activities.
const activityDate = (() => {
  let date = addDays(checkIn, 1)
  while ([1, 2].includes(new Date(`${date}T00:00:00Z`).getUTCDay())) date = addDays(date, 1)
  return date
})()

let passed = 0
let failed = 0
function check(name, cond, detail = '') {
  if (cond) { passed++; console.log('PASS', name) }
  else { failed++; console.log('FAIL', name, detail) }
}

async function main() {
  // health
  const health = await req('/api/health')
  check('health', health.status === 200 && health.json?.ok === true, JSON.stringify(health.json))

  // availability
  const avail = await req(`/api/availability?checkIn=${checkIn}&checkOut=${checkOut}&adults=2`)
  check('availability', avail.status === 200 && Array.isArray(avail.json?.rooms), JSON.stringify(avail.json).slice(0, 200))

  // setup owner if needed
  const status = await req('/api/auth/setup-status')
  if (status.json?.needsSetup) {
    const setup = await req('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Owner', email: 'owner@example.com', password: 'password1234' }),
    })
    check('setup', setup.status === 201 || setup.status === 200, JSON.stringify(setup.json))
  }

  // login
  const login = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'owner@example.com', password: 'password1234' }),
  })
  check('login', login.status === 200, JSON.stringify(login.json))

  const me = await req('/api/auth/me')
  check('me', me.status === 200 && me.json?.staff?.role === 'owner', JSON.stringify(me.json))

  // dashboard
  const dash = await req('/api/admin/dashboard')
  check('dashboard', dash.status === 200, JSON.stringify(dash.json).slice(0, 200))

  // booking #1
  const bookingPayload = {
    room: 'deluxe-valley-room',
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    rate: 'flexible',
    name: 'Test Guest',
    email: 'guest@test.local',
    terms: true,
  }
  const b1 = await req('/api/bookings', { method: 'POST', body: JSON.stringify(bookingPayload) })
  check('booking1', b1.status === 201 && b1.json?.reference, JSON.stringify(b1.json))
  const ref1 = b1.json?.reference

  // exhaust inventory for those nights, then the next booking must be refused
  let blocked = false
  for (let i = 0; i < 13; i++) {
    const r = await req('/api/bookings', { method: 'POST', body: JSON.stringify({ ...bookingPayload, name: `Guest ${i}`, email: `g${i}@test.local` }) })
    if (r.status === 409) { blocked = true; break }
  }
  check('double-booking-blocked', blocked, 'no 409 after exhausting rooms')

  // guest session
  if (ref1) {
    const gs = await req('/api/guest/session', {
      method: 'POST',
      body: JSON.stringify({ reference: ref1, email: 'guest@test.local' }),
    })
    check('guest-session', gs.status === 200, JSON.stringify(gs.json))
    const gme = await req('/api/guest/me')
    const firstRef = gme.json?.reservations?.[0]?.reference
    check('guest-me', gme.status === 200 && firstRef, JSON.stringify(gme.json).slice(0, 200))
  }

  // experiences
  const exp = await req('/api/experiences', {
    method: 'POST',
    body: JSON.stringify({ experience: 'snowshoe-hut', date: activityDate, guests: 2, name: 'Test Guest', email: 'guest@test.local' }),
  })
  check('experience', exp.status === 201, JSON.stringify(exp.json))

  // tables
  const table = await req('/api/tables', {
    method: 'POST',
    body: JSON.stringify({ venue: 'lumiere', date: activityDate, time: '19:00', party: 2, name: 'Test Guest', email: 'guest@test.local' }),
  })
  check('table', table.status === 201, JSON.stringify(table.json))

  // spa
  const spa = await req('/api/spa', {
    method: 'POST',
    body: JSON.stringify({ treatment: 'hot-stone', date: activityDate, time: '10:30', name: 'Test Guest', email: 'guest@test.local' }),
  })
  check('spa', spa.status === 201, JSON.stringify(spa.json))

  console.log(`\n${passed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(1) })
