import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * Live prices for the public site.
 *
 * The management system writes room rates to D1; `/api/rates` is the public
 * read of that same table. The content file stays the fallback so the site is
 * never empty if the API is slow or the database has not been seeded yet.
 */
export type LiveRoom = {
  slug: string
  name: string
  price: number
  maxGuests: number
  maxAdults: number
  active: boolean
}

type RatesState = {
  rooms: Record<string, LiveRoom>
  live: boolean
  updatedAt: string | null
  currency: string
}

type Ctx = RatesState & {
  priceFor: (slug: string, fallback: number) => number
  roomFor: (slug: string) => LiveRoom | undefined
}

const RatesContext = createContext<Ctx | null>(null)

export function RatesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RatesState>({ rooms: {}, live: false, updatedAt: null, currency: 'CHF' })

  useEffect(() => {
    let alive = true
    let last = 0
    const load = () => {
      last = Date.now()
      fetch('/api/rates', { cache: 'no-store' })
        .then(async (res) => {
          if (!res.ok) throw new Error('rates unavailable')
          return (await res.json()) as { rooms?: LiveRoom[]; updatedAt?: string; currency?: string }
        })
        .then((data) => {
          if (!alive || !Array.isArray(data.rooms)) return
          setState({
            rooms: Object.fromEntries(data.rooms.map((r) => [r.slug, r])),
            live: true,
            updatedAt: data.updatedAt ?? null,
            currency: data.currency ?? 'CHF',
          })
        })
        .catch(() => {
          /* keep the content fallback */
        })
    }
    load()
    // Returning from the staff workspace should show the rate it just published.
    const onFocus = () => {
      if (Date.now() - last > 3000) load()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      alive = false
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [])

  const priceFor = useCallback((slug: string, fallback: number) => {
    const room = state.rooms[slug]
    return room && room.active && Number(room.price) > 0 ? Number(room.price) : fallback
  }, [state.rooms])

  const roomFor = useCallback((slug: string) => state.rooms[slug], [state.rooms])

  return <RatesContext.Provider value={{ ...state, priceFor, roomFor }}>{children}</RatesContext.Provider>
}

export function useRates() {
  const ctx = useContext(RatesContext)
  if (!ctx) throw new Error('useRates needs <RatesProvider>')
  return ctx
}
