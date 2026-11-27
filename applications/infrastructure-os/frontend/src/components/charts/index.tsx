import { useEffect, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, TrendingDown, TrendingUp } from 'lucide-react';
import { currency, number } from '@/lib/format';
import { indianCompact } from '@/lib/format';

/**
 * Shared chart chrome and tokens. Every chart in the product renders inside a
 * ChartCard so titles, tooltips, axes, empty states and fullscreen behaviour
 * stay consistent and accessible.
 */

export const AXIS = {
  tick: { fill: '#8EA2B7', fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const GRID = {
  stroke: 'rgba(48, 71, 94, 0.45)',
  strokeDasharray: '3 6',
  vertical: false,
} as const;

export const LEGEND_STYLE = {
  fontSize: 11,
  color: '#8EA2B7',
  paddingTop: 6,
} as const;

export const TOOLTIP_STYLE = {
  background: 'rgba(14, 24, 35, 0.97)',
  border: '1px solid rgba(78, 108, 137, 0.55)',
  borderRadius: 10,
  boxShadow: '0 18px 40px -22px rgba(0,0,0,0.9)',
  padding: '8px 10px',
  fontSize: 12,
} as const;

/** Chart axis ticks use Indian lakh/crore shorthand, never M/B. */
export function compactAxis(value: number | string): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return String(value);
  return indianCompact(parsed);
}

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter,
  labelFormatter,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  valueFormatter?: (value: number, entry: TooltipEntry) => string;
  labelFormatter?: (label: string | number | undefined) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded-[10px] border border-hairline-strong/80 bg-[#0e1823]/97 px-3 py-2 shadow-2xl backdrop-blur">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
        {labelFormatter ? labelFormatter(label) : label}
      </p>
      <ul className="space-y-1">
        {payload.map((entry, index) => (
          <li key={`${String(entry.dataKey ?? entry.name ?? index)}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-ink-muted">
              <span
                className="h-2 w-2 rounded-[2px]"
                style={{ background: entry.color ?? '#4B98FF' }}
                aria-hidden
              />
              {String(entry.name ?? entry.dataKey ?? '')}
            </span>
            <span className="numeric font-medium text-ink">
              {valueFormatter
                ? valueFormatter(Number(entry.value ?? 0), entry)
                : Number.isFinite(Number(entry.value))
                  ? number(entry.value)
                  : String(entry.value ?? '—')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  actions,
  children,
  height = 260,
  empty = false,
  emptyTitle = 'No data in this view',
  emptyDescription,
  footer,
  className = '',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  height?: number;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  footer?: ReactNode;
  className?: string;
}) {
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [fullscreen]);

  return (
    <section
      className={`panel overflow-hidden ${fullscreen ? 'fixed inset-3 z-[80] flex flex-col shadow-2xl' : 'flex h-full flex-col'} ${className}`}
      aria-label={typeof title === 'string' ? title : undefined}
    >
      <header className="flex items-start justify-between gap-3 border-b border-hairline/70 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-3 w-[3px] rounded-full accent-gradient" aria-hidden />
            <h2 className="truncate text-[13px] font-semibold text-ink">{title}</h2>
          </div>
          {subtitle ? <p className="mt-0.5 truncate pl-[11px] text-[11px] text-ink-muted">{subtitle}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions}
          <button
            type="button"
            onClick={() => setFullscreen((value) => !value)}
            className="rounded-md p-1.5 text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink"
            aria-label={fullscreen ? `Exit fullscreen ${String(title)}` : `Fullscreen ${String(title)}`}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen chart'}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      <div
        className={`relative px-2 pb-2 pt-3 ${fullscreen ? 'min-h-0 flex-1' : 'flex-none'}`}
        style={fullscreen ? undefined : { height }}
      >
        {empty ? (
          <ChartEmpty title={emptyTitle} description={emptyDescription} />
        ) : (
          <div className="h-full w-full">{children}</div>
        )}
      </div>

      {footer ? <footer className="border-t border-hairline/60 px-4 py-2 text-[11px] text-ink-faint">{footer}</footer> : null}
    </section>
  );
}

export function ChartEmpty({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 px-6 text-center">
      <svg width="52" height="34" viewBox="0 0 52 34" aria-hidden className="text-ink-faint/60">
        <path d="M2 27 L14 18 L23 22 L34 9 L50 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M2 32 H50" stroke="currentColor" strokeWidth="1" strokeDasharray="2 4" />
        <circle cx="34" cy="9" r="2.4" fill="currentColor" opacity="0.7" />
      </svg>
      <p className="text-xs font-medium text-ink-soft">{title}</p>
      <p className="max-w-[280px] text-[11px] leading-relaxed text-ink-faint">
        {description ?? 'Records will appear here once they exist in this workspace.'}
      </p>
    </div>
  );
}

/** Radial completion indicator used in the command center. */
export function Ring({
  value,
  size = 132,
  thickness = 9,
  label,
  sublabel,
  tone = 'var(--accent)',
}: {
  value: number;
  size?: number;
  thickness?: number;
  label?: string;
  sublabel?: string;
  tone?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={thickness}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22,1,0.36,1)', filter: `drop-shadow(0 0 6px ${tone}55)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="metric-value text-2xl font-semibold text-ink">{Math.round(clamped)}%</span>
        {label ? <span className="text-[10px] uppercase tracking-[0.14em] text-ink-muted">{label}</span> : null}
        {sublabel ? <span className="mt-0.5 text-[10px] text-ink-faint">{sublabel}</span> : null}
      </div>
      <span className="sr-only">{`${Math.round(clamped)} percent ${label ?? ''}`}</span>
    </div>
  );
}

export function Delta({
  value,
  suffix = '',
  positiveIsGood = true,
}: {
  value: number;
  suffix?: string;
  positiveIsGood?: boolean;
}) {
  const up = value >= 0;
  const good = positiveIsGood ? up : !up;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-medium ${good ? 'text-approve' : 'text-danger'}`}
    >
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      <span className="numeric">
        {Math.abs(value).toFixed(1)}
        {suffix}
      </span>
    </span>
  );
}

export function MoneyTick({ value }: { value: number | string }) {
  return <>{compactAxis(value)}</>;
}

export function moneyTooltip(currencyCode?: string) {
  return (value: number) => currency(value, currencyCode, true);
}
