import { motion } from 'motion/react'
import { useState } from 'react'

import { cx } from '../lib/cx'

/* ------------------------------------------------------------------ *
 * A top-down floor plan. Tables are positioned as percentages so the
 * same drawing works on any width; seats are drawn as dots around the
 * edge. Colour carries the service state: mint free, citrus reserved,
 * azure seated.
 * ------------------------------------------------------------------ */

export type FloorState = 'free' | 'reserved' | 'seated'

export type FloorTable = {
  id: string
  label: string
  seats: number
  area?: string | null
  zone?: string | null
  pos_x?: number | null
  pos_y?: number | null
  shape?: string | null
  state?: string
  guest_name?: string | null
  booking_time?: string | null
  reference?: string | null
}

export type FloorFixture = { label: string; x: number; y: number; w?: number; h?: number; tone?: 'warm' | 'cool' | 'neutral' }

export const FLOOR_TONES: Record<FloorState, { label: string; ring: string; fill: string; glow: string; dot: string; text: string }> = {
  free: { label: 'Free', ring: '#5fd39b', fill: 'rgb(95 211 155 / 0.13)', glow: 'rgb(95 211 155 / 0.5)', dot: '#5fd39b', text: '#9cf0c4' },
  reserved: { label: 'Reserved', ring: '#ffd166', fill: 'rgb(255 209 102 / 0.13)', glow: 'rgb(255 209 102 / 0.45)', dot: '#ffd166', text: '#ffe3a3' },
  seated: { label: 'Seated', ring: '#5aa9ff', fill: 'rgb(90 169 255 / 0.16)', glow: 'rgb(90 169 255 / 0.5)', dot: '#5aa9ff', text: '#a8d0ff' },
}

const FIXTURE_TONES = {
  warm: { border: 'rgb(255 143 107 / 0.35)', background: 'rgb(255 143 107 / 0.08)', color: 'rgb(255 180 158 / 0.9)' },
  cool: { border: 'rgb(79 209 197 / 0.3)', background: 'rgb(79 209 197 / 0.07)', color: 'rgb(150 235 227 / 0.9)' },
  neutral: { border: 'rgb(255 255 255 / 0.12)', background: 'rgb(255 255 255 / 0.03)', color: 'rgb(255 255 255 / 0.5)' },
}

export function FloorPlan({
  tables,
  fixtures = [],
  selectedId,
  onSelect,
  minHeight = 430,
}: {
  tables: FloorTable[]
  fixtures?: FloorFixture[]
  selectedId?: string | null
  onSelect: (id: string) => void
  minHeight?: number
}) {
  const [hover, setHover] = useState<string | null>(null)

  return (
    <div className="pms-floor relative w-full overflow-hidden rounded-2xl border border-white/[0.07]" style={{ minHeight }}>
      {fixtures.map((f) => {
        const tone = FIXTURE_TONES[f.tone ?? 'neutral']
        return (
          <div
            key={f.label}
            className="pointer-events-none absolute hidden items-center justify-center rounded-md border border-dashed px-2 text-center text-[9px] uppercase tracking-[0.16em] sm:flex"
            style={{
              left: `${f.x}%`,
              top: `${f.y}%`,
              width: `${f.w ?? 16}%`,
              height: `${f.h ?? 7}%`,
              transform: 'translate(-50%, -50%)',
              borderColor: tone.border,
              background: tone.background,
              color: tone.color,
            }}
          >
            {f.label}
          </div>
        )
      })}

      {tables.map((t, index) => {
        const state = (t.state ?? 'free') as FloorState
        const tone = FLOOR_TONES[state] ?? FLOOR_TONES.free
        const size = Math.min(86, 48 + Number(t.seats) * 4)
        const selected = selectedId === t.id
        const show = selected || hover === t.id
        return (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => onSelect(t.id)}
            onMouseEnter={() => setHover(t.id)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(t.id)}
            onBlur={() => setHover(null)}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: Math.min(0.4, index * 0.03) }}
            className="absolute z-10 outline-none"
            style={{ left: `${Number(t.pos_x ?? 50)}%`, top: `${Number(t.pos_y ?? 50)}%`, width: size, height: size, transform: 'translate(-50%, -50%)' }}
            aria-pressed={selected}
            aria-label={`Table ${t.label}, ${t.seats} seats, ${tone.label}`}
          >
            {Array.from({ length: Math.max(0, Number(t.seats)) }).map((_, i) => {
              const angle = (i / Math.max(1, Number(t.seats))) * Math.PI * 2 - Math.PI / 2
              const radius = size / 2 + 5
              return (
                <span
                  key={i}
                  className="absolute size-1.5 rounded-full"
                  style={{
                    left: `calc(50% + ${Math.cos(angle) * radius}px)`,
                    top: `calc(50% + ${Math.sin(angle) * radius}px)`,
                    transform: 'translate(-50%, -50%)',
                    background: tone.ring,
                    opacity: 0.8,
                  }}
                />
              )
            })}

            <span
              className={cx(
                'relative grid size-full place-content-center gap-0.5 border text-center transition-transform duration-200',
                t.shape === 'booth' ? 'rounded-xl' : 'rounded-full',
                show && 'scale-[1.06]',
              )}
              style={{
                borderColor: tone.ring,
                background: selected ? `linear-gradient(160deg, ${tone.fill}, rgb(8 11 18 / 0.9))` : `linear-gradient(160deg, ${tone.fill}, rgb(8 11 18 / 0.75))`,
                boxShadow: show ? `0 0 0 1.5px ${tone.ring}, 0 0 26px ${tone.glow}` : `0 0 16px ${tone.glow}`,
              }}
            >
              <span className="font-display text-[14px] leading-none text-white">{t.label}</span>
              <span className="text-[8.5px] uppercase tracking-[0.14em]" style={{ color: tone.text }}>
                {t.seats}p
              </span>
              {state === 'seated' && <span className="absolute -right-0.5 -top-0.5 size-2 animate-pulse rounded-full" style={{ background: tone.ring, boxShadow: `0 0 10px ${tone.ring}` }} />}
            </span>

            {show && t.guest_name && (
              <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-3 w-max max-w-[180px] -translate-x-1/2 rounded-lg border border-white/10 bg-abyss/95 px-2.5 py-1.5 text-[10.5px] leading-tight text-white/85 shadow-xl backdrop-blur">
                {t.guest_name}
                {t.booking_time && <span className="ml-1 text-white/40">· {String(t.booking_time).slice(0, 5)}</span>}
              </span>
            )}
          </motion.button>
        )
      })}

      {!tables.length && <div className="absolute inset-0 grid place-items-center text-[12px] text-white/35">No tables on this floor yet.</div>}
    </div>
  )
}

export function FloorLegend({ tables, className }: { tables: FloorTable[]; className?: string }) {
  const order: FloorState[] = ['free', 'reserved', 'seated']
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-white/45', className)}>
      {order.map((state) => (
        <span key={state} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: FLOOR_TONES[state].dot, boxShadow: `0 0 8px ${FLOOR_TONES[state].dot}` }} />
          {FLOOR_TONES[state].label}
          <span className="tabular-nums text-white/75">{tables.filter((t) => (t.state ?? 'free') === state).length}</span>
        </span>
      ))}
      <span className="ml-auto hidden items-center gap-1.5 text-white/25 sm:inline-flex">
        <span className="size-1.5 rounded-full border border-dashed border-white/30" /> Kitchen, bar and entrances
      </span>
    </div>
  )
}
