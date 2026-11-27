import type { ReactNode } from 'react';
import { cn } from '../utils/cn';
import { chartAxis, chartGrid, tooltipStyle } from './tokens';

export function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
  height = 260,
  footer,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  height?: number;
  footer?: ReactNode;
}) {
  return (
    <section className={cn('card-surface flex flex-col', className)}>
      <header className="flex items-start justify-between gap-4 px-5 pt-5">
        <div>
          <h3 className="text-[13.5px] font-medium text-ink">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      <div className="flex-1 px-2 pb-2 pt-4" style={{ minHeight: height }}>
        {children}
      </div>
      {footer ? <div className="border-t border-line px-5 py-3 text-[11.5px] text-muted">{footer}</div> : null}
    </section>
  );
}

export const axisProps = {
  tick: { fill: chartAxis.stroke, fontSize: chartAxis.fontSize },
  axisLine: chartAxis.axisLine,
  tickLine: chartAxis.tickLine,
} as const;

export const gridProps = chartGrid;

export const tooltipProps = {
  contentStyle: tooltipStyle,
  itemStyle: { color: '#f7f5f1' },
  labelStyle: { color: '#bdb6a9', marginBottom: 4, fontSize: 11 },
  cursor: { fill: 'rgba(23,22,20,0.04)' },
} as const;

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function ProgressBar({ value, tone = 'ink' }: { value: number; tone?: 'ink' | 'muted' | 'positive' }) {
  const bg = tone === 'positive' ? 'bg-positive' : tone === 'muted' ? 'bg-[#b7b0a4]' : 'bg-ink';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
      <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out', bg)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}
