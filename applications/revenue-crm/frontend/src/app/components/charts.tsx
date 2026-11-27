import { motion } from 'motion/react'
import { useId, useState } from 'react'

import { cx } from '../lib/cx'
import { money, moneyCompact } from '../lib/format'

// Futuristic animated Area Chart with Neon Cyan line and gradient glow
export function AreaChart({
  data,
  height = 240,
  className,
  forecastData,
}: {
  data: { label: string; value: number }[]
  height?: number
  className?: string
  forecastData?: { label: string; value: number }[]
}) {
  const gradientId = useId()
  const forecastGradId = useId()
  const [hover, setHover] = useState<number | null>(null)
  const [hoverForecast, setHoverForecast] = useState<number | null>(null)

  const w = 680
  const h = height
  const padX = 16
  const padTop = 24
  const padBottom = 32

  const allValues = [...data.map((d) => d.value), ...(forecastData?.map((d) => d.value) ?? [])]
  const max = Math.max(1, ...allValues) * 1.18
  const totalPoints = data.length + (forecastData ? forecastData.length - 1 : 0)
  const step = totalPoints > 1 ? (w - padX * 2) / (totalPoints - 1) : 0

  const points = data.map((d, i) => ({
    x: padX + i * step,
    y: padTop + (h - padTop - padBottom) * (1 - d.value / max),
  }))

  const forecastPoints = forecastData
    ? forecastData.map((d, i) => {
        const idx = data.length - 1 + i
        return {
          x: padX + idx * step,
          y: padTop + (h - padTop - padBottom) * (1 - d.value / max),
        }
      })
    : []

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
  const area = `${line} L${points[points.length - 1]?.x ?? 0},${h - padBottom} L${padX},${h - padBottom} Z`

  const forecastLine = forecastPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
  const forecastArea = forecastPoints.length
    ? `${forecastLine} L${forecastPoints[forecastPoints.length - 1].x},${h - padBottom} L${forecastPoints[0].x},${h - padBottom} Z`
    : ''

  const ticks = [0.25, 0.5, 0.75, 1]

  return (
    <div className={cx('relative select-none', className)}>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full overflow-visible" preserveAspectRatio="none" onMouseLeave={() => { setHover(null); setHoverForecast(null); }}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.35" />
            <stop offset="85%" stopColor="#00f0ff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#00f0ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={forecastGradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#bd00ff" stopOpacity="0.3" />
            <stop offset="85%" stopColor="#bd00ff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#bd00ff" stopOpacity="0" />
          </linearGradient>
          <filter id="cyanGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Gridlines */}
        {ticks.map((t) => (
          <line
            key={t}
            x1={padX}
            x2={w - padX}
            y1={padTop + (h - padTop - padBottom) * (1 - t)}
            y2={padTop + (h - padTop - padBottom) * (1 - t)}
            stroke="rgba(255, 255, 255, 0.07)"
            strokeDasharray="3 4"
          />
        ))}

        {/* Historical Area & Line */}
        <motion.path d={area} fill={`url(#${gradientId})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.2 }} />
        <motion.path
          d={line}
          fill="none"
          stroke="#00f0ff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          filter="url(#cyanGlow)"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />

        {/* Forecast Area & Line (Neon Purple) */}
        {forecastLine && (
          <>
            <motion.path d={forecastArea} fill={`url(#${forecastGradId})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }} />
            <motion.path
              d={forecastLine}
              fill="none"
              stroke="#bd00ff"
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1, delay: 0.3, ease: 'easeOut' }}
            />
          </>
        )}

        {/* Hover detection targets for historical */}
        {points.map((p, i) => (
          <g key={`p-${i}`}>
            <rect
              x={p.x - step / 2}
              y={0}
              width={step || w}
              height={h - padBottom}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => { setHover(i); setHoverForecast(null); }}
            />
            {hover === i && (
              <>
                <line x1={p.x} x2={p.x} y1={padTop} y2={h - padBottom} stroke="rgba(0, 240, 255, 0.4)" strokeDasharray="2 2" />
                <circle cx={p.x} cy={p.y} r="6" fill="#0a0b0e" stroke="#00f0ff" strokeWidth="2.5" filter="drop-shadow(0 0 8px rgba(0,240,255,0.8))" />
              </>
            )}
          </g>
        ))}

        {/* Hover detection targets for forecast */}
        {forecastPoints.slice(1).map((p, i) => {
          const idx = i + 1
          return (
            <g key={`fp-${idx}`}>
              <rect
                x={p.x - step / 2}
                y={0}
                width={step || w}
                height={h - padBottom}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => { setHoverForecast(idx); setHover(null); }}
              />
              {hoverForecast === idx && (
                <>
                  <line x1={p.x} x2={p.x} y1={padTop} y2={h - padBottom} stroke="rgba(189, 0, 255, 0.4)" strokeDasharray="2 2" />
                  <circle cx={p.x} cy={p.y} r="6" fill="#0a0b0e" stroke="#bd00ff" strokeWidth="2.5" filter="drop-shadow(0 0 8px rgba(189,0,255,0.8))" />
                </>
              )}
            </g>
          )
        })}

        {/* X-axis labels */}
        {data.map((d, i) => (
          <text
            key={`l-${d.label}`}
            x={points[i].x}
            y={h - 10}
            textAnchor="middle"
            fontSize="11"
            fontWeight="500"
            fill="rgba(240, 242, 248, 0.5)"
          >
            {d.label}
          </text>
        ))}

        {forecastData?.slice(1).map((d, i) => {
          const pt = forecastPoints[i + 1]
          return (
            <text
              key={`fl-${d.label}`}
              x={pt.x}
              y={h - 10}
              textAnchor="middle"
              fontSize="11"
              fontWeight="600"
              fill="#bd00ff"
            >
              {d.label}*
            </text>
          )
        })}
      </svg>

      {/* Tooltip for historical points */}
      {hover !== null && (
        <div
          className="pointer-events-none absolute -top-2 -translate-x-1/2 rounded-tile border border-accent/40 bg-plexus/95 px-3 py-1.5 text-center shadow-[0_0_20px_rgba(0,240,255,0.4)] backdrop-blur-md transition-all duration-75"
          style={{ left: `${(points[hover].x / w) * 100}%` }}
        >
          <div className="text-[10.5px] uppercase font-semibold tracking-wider text-accent">{data[hover].label}</div>
          <div className="text-[14px] font-bold tabular-nums text-white">{money(data[hover].value)}</div>
        </div>
      )}

      {/* Tooltip for forecast points */}
      {hoverForecast !== null && forecastData && (
        <div
          className="pointer-events-none absolute -top-2 -translate-x-1/2 rounded-tile border border-purple/40 bg-plexus/95 px-3 py-1.5 text-center shadow-[0_0_20px_rgba(189,0,255,0.4)] backdrop-blur-md transition-all duration-75"
          style={{ left: `${(forecastPoints[hoverForecast].x / w) * 100}%` }}
        >
          <div className="text-[10.5px] uppercase font-semibold tracking-wider text-purple">{forecastData[hoverForecast].label} (Forecast)</div>
          <div className="text-[14px] font-bold tabular-nums text-white">{money(forecastData[hoverForecast].value)}</div>
        </div>
      )}
    </div>
  )
}

// Stage Bars with glow indicators
export function StageBars({ data }: { data: { label: string; value: number; count: number; tone: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <ul className="flex flex-col gap-3.5">
      {data.map((d, i) => (
        <li key={d.label} className="group grid grid-cols-[96px_1fr_auto] items-center gap-3 text-[13px]">
          <span className="truncate text-muted font-medium transition-colors group-hover:text-fg">{d.label}</span>
          <span className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.05] p-0.5">
            <motion.span
              className="block h-full rounded-full transition-all"
              style={{
                background: d.tone,
                boxShadow: `0 0 12px ${d.tone}60`,
              }}
              initial={{ width: 0 }}
              animate={{ width: `${(d.value / max) * 100}%` }}
              transition={{ duration: 0.9, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
            />
          </span>
          <span className="w-[84px] text-right tabular-nums">
            <span className="font-semibold text-fg">{moneyCompact(d.value)}</span>
            <span className="ml-1 text-[11px] text-faint">({d.count})</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

// Conversion Funnel Component
export function ConversionFunnel({
  stages,
}: {
  stages: { stage: string; count: number; value: number; convRate: number; color: string }[]
}) {
  return (
    <div className="space-y-3">
      {stages.map((st, i) => (
        <div key={st.stage} className="rounded-control border border-line bg-surface/60 p-3 backdrop-blur-md transition-all hover:border-accent/30 hover:shadow-[0_0_15px_rgba(0,240,255,0.12)]">
          <div className="flex items-center justify-between text-[12.5px]">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: st.color, boxShadow: `0 0 8px ${st.color}` }} />
              <span className="font-semibold text-fg capitalize">{st.stage}</span>
              <span className="text-faint">({st.count} deals)</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-semibold tabular-nums text-fg">{moneyCompact(st.value)}</span>
              <span
                className="rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                style={{
                  background: `${st.color}20`,
                  color: st.color,
                  border: `1px solid ${st.color}40`,
                }}
              >
                {st.convRate}%
              </span>
            </div>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.04]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: st.color, boxShadow: `0 0 10px ${st.color}` }}
              initial={{ width: 0 }}
              animate={{ width: `${st.convRate}%` }}
              transition={{ duration: 0.8, delay: i * 0.1 }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
