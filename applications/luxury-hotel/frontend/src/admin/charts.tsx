import { motion, useReducedMotion } from 'motion/react'
import { useId, useMemo, useState } from 'react'

import { cx } from '../lib/cx'

/* ------------------------------------------------------------------ *
 * Small, dependency-free chart set drawn as SVG. They read real data
 * from the admin API, animate once into view and respond to hover.
 * ------------------------------------------------------------------ */

type Point = { label: string; value: number }

const PAD = { top: 14, right: 6, bottom: 22, left: 6 }
const W = 640
const H = 220
const PLOT_W = W - PAD.left - PAD.right
const PLOT_H = H - PAD.top - PAD.bottom

function useCoords(data: Point[], max?: number) {
  return useMemo(() => {
    const peak = Math.max(1, ...data.map((d) => d.value))
    const top = max ?? peak
    const step = data.length > 1 ? PLOT_W / (data.length - 1) : 0
    return data.map((d, i) => ({
      ...d,
      x: PAD.left + i * step,
      y: PAD.top + PLOT_H - (d.value / top) * PLOT_H,
    }))
  }, [data, max])
}

/** Catmull-Rom to cubic bezier; keeps the line soft without looking wobbly. */
function smooth(points: { x: number; y: number }[]) {
  if (points.length < 2) return ''
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`
  }
  return d
}

export type ChartTone = 'teal' | 'violet' | 'gold'

const TONES: Record<ChartTone, { line: string; from: string; to: string; soft: string }> = {
  teal: { line: '#4fd1c5', from: 'rgb(79 209 197 / 0.5)', to: 'rgb(79 209 197 / 0)', soft: 'rgb(79 209 197 / 0.18)' },
  violet: { line: '#8b7bff', from: 'rgb(139 123 255 / 0.5)', to: 'rgb(139 123 255 / 0)', soft: 'rgb(139 123 255 / 0.18)' },
  gold: { line: '#d9b678', from: 'rgb(217 182 120 / 0.5)', to: 'rgb(217 182 120 / 0)', soft: 'rgb(217 182 120 / 0.18)' },
}

export function AreaChart({
  data,
  tone = 'teal',
  format = (v: number) => String(v),
  height = 230,
  max,
  unit,
}: {
  data: Point[]
  tone?: ChartTone
  format?: (v: number) => string
  height?: number
  max?: number
  unit?: string
}) {
  const reduce = useReducedMotion()
  const uid = useId().replace(/[:]/g, '')
  const points = useCoords(data, max)
  const [hover, setHover] = useState<number | null>(null)
  const t = TONES[tone]
  const line = smooth(points)
  const area = points.length
    ? `${line} L ${points[points.length - 1].x} ${PAD.top + PLOT_H} L ${points[0].x} ${PAD.top + PLOT_H} Z`
    : ''
  const peak = points[hover ?? points.length - 1]
  const labels = points.filter((_, i) => i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 5) === 0)

  if (!data.length) {
    return <div className="grid h-[180px] place-items-center text-sm text-white/35">No data for this period yet.</div>
  }

  return (
    <div className="relative select-none" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label={`Trend over ${data.length} points`}>
        <defs>
          <linearGradient id={`fill-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={t.from} />
            <stop offset="100%" stopColor={t.to} />
          </linearGradient>
          <linearGradient id={`line-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={t.line} stopOpacity="0.55" />
            <stop offset="60%" stopColor={t.line} />
            <stop offset="100%" stopColor={tone === 'teal' ? '#8b7bff' : t.line} />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={PAD.top + PLOT_H * f}
            y2={PAD.top + PLOT_H * f}
            stroke="rgb(255 255 255 / 0.06)"
            strokeDasharray={f === 1 ? undefined : '2 6'}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <motion.path
          d={area}
          fill={`url(#fill-${uid})`}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.1, delay: 0.2 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke={`url(#line-${uid})`}
          strokeWidth={2}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1] }}
        />
        {hover !== null && (
          <g>
            <line x1={peak.x} x2={peak.x} y1={PAD.top} y2={PAD.top + PLOT_H} stroke="rgb(255 255 255 / 0.22)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
            <circle cx={peak.x} cy={peak.y} r={7} fill={t.soft} />
            <circle cx={peak.x} cy={peak.y} r={3} fill={t.line} />
          </g>
        )}
        {points.map((p, i) => (
          <rect
            key={p.label + i}
            x={p.x - PLOT_W / Math.max(1, points.length - 1) / 2}
            y={0}
            width={PLOT_W / Math.max(1, points.length - 1)}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-x-0 -bottom-1 flex justify-between px-1 text-[10px] tracking-wide text-white/35">
        {labels.map((l) => (
          <span key={l.label}>{l.label}</span>
        ))}
      </div>
      {hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-white/10 bg-abyss/95 px-2.5 py-1.5 text-[11px] text-white shadow-xl backdrop-blur"
          style={{ left: `${(peak.x / W) * 100}%`, top: `${(peak.y / H) * 100}%` }}
        >
          <span className="text-white/50">{peak.label}</span>
          <span className="ml-2 font-medium text-glow">{format(peak.value)}{unit}</span>
        </div>
      )}
    </div>
  )
}

export function BarChart({
  data,
  tone = 'teal',
  format = (v: number) => String(v),
  height = 200,
  horizontal = false,
}: {
  data: Point[]
  tone?: ChartTone
  format?: (v: number) => string
  height?: number
  horizontal?: boolean
}) {
  const reduce = useReducedMotion()
  const t = TONES[tone]
  const peak = Math.max(1, ...data.map((d) => d.value))
  if (!data.length) return <div className="grid h-[140px] place-items-center text-sm text-white/35">Nothing recorded yet.</div>

  if (horizontal) {
    return (
      <div className="grid gap-3">
        {data.map((d, i) => (
          <div key={d.label} className="grid grid-cols-[86px_1fr_auto] items-center gap-3 text-[12px]">
            <span className="truncate capitalize text-white/55">{d.label}</span>
            <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, ${t.line}, ${tone === 'teal' ? '#8b7bff' : t.line})`, boxShadow: `0 0 14px ${t.soft}` }}
                initial={reduce ? false : { width: 0 }}
                whileInView={{ width: `${(d.value / peak) * 100}%` }}
                viewport={{ once: true }}
                transition={{ duration: 0.9, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
            <span className="tabular-nums text-white/75">{format(d.value)}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={d.label} className="group flex h-full flex-1 flex-col justify-end gap-2">
          <div className="relative flex-1">
            <motion.div
              className="absolute inset-x-0 bottom-0 rounded-t-md"
              style={{ background: `linear-gradient(180deg, ${t.line}, ${t.line}22)`, boxShadow: `0 0 18px ${t.soft}` }}
              initial={reduce ? false : { height: 0 }}
              whileInView={{ height: `${Math.max(2, (d.value / peak) * 100)}%` }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
            />
            <span className="absolute inset-x-0 -top-5 text-center text-[10px] text-white/0 transition-colors group-hover:text-white/75">{format(d.value)}</span>
          </div>
          <span className="truncate text-center text-[10px] text-white/35">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

export function Donut({
  segments,
  size = 168,
  thickness = 12,
  centerLabel,
  centerValue,
}: {
  segments: { label: string; value: number; color: string }[]
  size?: number
  thickness?: number
  centerLabel?: string
  centerValue?: string
}) {
  const reduce = useReducedMotion()
  const total = segments.reduce((s, x) => s + x.value, 0)
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0

  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.05)" strokeWidth={thickness} />
          {segments.map((s) => {
            const len = (s.value / Math.max(1, total)) * c
            const dash = `${len} ${c - len}`
            const el = (
              <motion.circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeLinecap="round"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                initial={reduce ? false : { opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                style={{ filter: `drop-shadow(0 0 6px ${s.color}66)` }}
              />
            )
            offset += len
            return el
          })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <div className="font-display text-2xl text-white">{centerValue}</div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-white/40">{centerLabel}</div>
        </div>
      </div>
      <ul className="grid gap-2 text-[12px]">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center gap-2 text-white/65">
            <span className="size-2 rounded-full" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
            <span className="capitalize">{s.label}</span>
            <span className="ml-auto tabular-nums text-white/40">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Sparkline({ values, tone = 'teal', width = 96, height = 30 }: { values: number[]; tone?: ChartTone; width?: number; height?: number }) {
  const reduce = useReducedMotion()
  const uid = useId().replace(/[:]/g, '')
  const t = TONES[tone]
  const max = Math.max(1, ...values)
  const min = Math.min(...values)
  const span = Math.max(1, max - min)
  const pts = values.map((v, i) => ({
    x: (i / Math.max(1, values.length - 1)) * width,
    y: height - 2 - ((v - min) / span) * (height - 5),
  }))
  if (values.length < 2) return null
  const line = smooth(pts)
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={`sp-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={t.from} />
          <stop offset="100%" stopColor={t.to} />
        </linearGradient>
      </defs>
      <path d={`${line} L ${width} ${height} L 0 ${height} Z`} fill={`url(#sp-${uid})`} />
      <motion.path
        d={line}
        fill="none"
        stroke={t.line}
        strokeWidth={1.6}
        strokeLinecap="round"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1 }}
      />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={2.4} fill={t.line} />
    </svg>
  )
}

/** A 270° arc gauge for a single percentage. */
export function Gauge({ value, size = 132, label }: { value: number; size?: number; label?: string }) {
  const reduce = useReducedMotion()
  const pct = Math.max(0, Math.min(100, value))
  const stroke = 10
  const r = (size - stroke) / 2
  const arc = 2 * Math.PI * r * 0.75
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="rotate-[135deg]">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={stroke} strokeDasharray={`${arc} ${2 * Math.PI * r}`} strokeLinecap="round" />
        <defs>
          <linearGradient id="gauge-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4fd1c5" />
            <stop offset="100%" stopColor="#8b7bff" />
          </linearGradient>
        </defs>
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#gauge-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${2 * Math.PI * r}`}
          initial={reduce ? false : { strokeDashoffset: arc }}
          whileInView={{ strokeDashoffset: arc * (1 - pct / 100) }}
          viewport={{ once: true }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: 'drop-shadow(0 0 8px rgb(79 209 197 / 0.45))' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <div className="font-display text-[34px] leading-none text-white">{Math.round(pct)}%</div>
        {label && <div className="mt-1 text-[10px] uppercase tracking-[0.18em] text-white/40">{label}</div>}
      </div>
    </div>
  )
}

/** Horizontal proportional strip, e.g. clean / dirty / out of order. */
export function StackedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = Math.max(1, parts.reduce((s, p) => s + p.value, 0))
  return (
    <div className="grid gap-2">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.05]">
        {parts.map((p, i) => (
          <motion.span
            key={p.label}
            initial={{ width: 0 }}
            whileInView={{ width: `${(p.value / total) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: i * 0.08 }}
            style={{ background: p.color, boxShadow: `0 0 12px ${p.color}80` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/45">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ background: p.color }} />
            {p.label} <span className="text-white/70">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cx('pms-card p-5 md:p-6', className)}>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-[19px] leading-tight text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-[12px] text-white/40">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
