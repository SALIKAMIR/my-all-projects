import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '../utils/cn';

function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100;
      const y = 26 - ((value - min) / span) * 22;
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={cn('h-7 w-20', className)} aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.4" vectorEffect="non-scaling-stroke" opacity="0.75" />
    </svg>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  delta,
  deltaLabel = 'vs. last period',
  series,
  icon,
  emphasis,
  className,
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: number | null;
  deltaLabel?: string;
  series?: number[];
  icon?: ReactNode;
  emphasis?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const DeltaIcon = delta == null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const deltaTone = delta == null || delta === 0 ? 'text-faint' : delta > 0 ? 'text-positive' : 'text-critical';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) onClick();
      }}
      className={cn(
        'card-surface group relative flex flex-col justify-between overflow-hidden p-5 transition-all duration-300',
        onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(23,22,20,0.35)]',
        emphasis && 'border-ink/10 bg-[#fcfbf9]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="eyebrow">{label}</span>
        {icon ? <span className="text-faint transition-colors group-hover:text-muted">{icon}</span> : null}
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display text-[30px] leading-none tracking-[-0.02em] text-ink">{value}</div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            {delta !== undefined ? (
              <span className={cn('inline-flex items-center gap-0.5 text-[11.5px] font-medium', deltaTone)}>
                <DeltaIcon className="h-3 w-3" />
                {delta == null ? '—' : `${Math.abs(delta)}%`}
              </span>
            ) : null}
            {delta !== undefined ? <span className="text-[11px] text-faint">{deltaLabel}</span> : null}
            {hint ? <span className="text-[11.5px] text-muted">{hint}</span> : null}
          </div>
        </div>
        {series && series.length > 1 ? <Sparkline values={series} className="text-[#b7b0a4]" /> : null}
      </div>
    </div>
  );
}
