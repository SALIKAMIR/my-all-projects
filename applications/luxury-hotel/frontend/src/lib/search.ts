import { ROOM_TYPES, type RoomType } from '@shared/content'
import { parseISO } from '@shared/dates'

// The stay a guest is searching for. It travels in the URL so the booking bar,
// the booking page and a reload all agree.
export type Search = { checkIn: string | null; checkOut: string | null; adults: number; children: number; type: RoomType | 'any'; offer: string | null; room: string | null }

export const DEFAULT_SEARCH: Search = { checkIn: null, checkOut: null, adults: 2, children: 0, type: 'any', offer: null, room: null }

const clamp = (n: number, lo: number, hi: number, fallback: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback)

export function readSearch(params: URLSearchParams): Search {
  const date = (k: string) => {
    const v = params.get(k)
    return v && parseISO(v) ? v : null
  }
  const type = params.get('type') as Search['type'] | null
  return {
    checkIn: date('checkIn'),
    checkOut: date('checkOut'),
    adults: clamp(Number(params.get('adults') ?? 2), 1, 6, 2),
    children: clamp(Number(params.get('children') ?? 0), 0, 4, 0),
    type: ROOM_TYPES.some((t) => t.value === type) ? (type as Search['type']) : 'any',
    offer: params.get('offer'),
    room: params.get('room'),
  }
}

export function searchToParams(s: Partial<Search>) {
  const p = new URLSearchParams()
  if (s.checkIn) p.set('checkIn', s.checkIn)
  if (s.checkOut) p.set('checkOut', s.checkOut)
  if (s.adults !== undefined) p.set('adults', String(s.adults))
  if (s.children) p.set('children', String(s.children))
  if (s.type && s.type !== 'any') p.set('type', s.type)
  if (s.offer) p.set('offer', s.offer)
  if (s.room) p.set('room', s.room)
  return p.toString()
}

export function guestsLabel(adults: number, children: number) {
  const a = `${adults} adult${adults === 1 ? '' : 's'}`
  return children ? `${a}, ${children} child${children === 1 ? '' : 'ren'}` : a
}
