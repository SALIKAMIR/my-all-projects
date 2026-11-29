import { useId, type ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CategoryPoint } from '../../lib/chart-utils';
import { activeCategoryPoints, categoryTotal } from '../../lib/chart-utils';
import ChartTooltip from './ChartTooltip';

export const BRAND_SERIES = ['#7764ef', '#2aa7a9', '#e58aa8', '#9284ee', '#57c4c5', '#efadc2', '#b3a9f5', '#84d2d3'];

/**
 * Donut chart card. Arc values, percentages and the centre total all derive
 * from the same mapped series, so the total always reconciles with the arcs.
 */
export default function DonutChartCard({
  title,
  sub,
  points,
  centerLabel,
  formatValue,
  actions,
  emptyState,
  height = 238,
}: {
  title: string;
  sub?: string;
  points: CategoryPoint[];
  centerLabel: string;
  formatValue: (value: number) => string;
  actions?: ReactNode;
  emptyState?: ReactNode;
  height?: number;
}) {
  const uid = useId().replace(/[:]/g, '');
  const active = activeCategoryPoints(points);
  const total = categoryTotal(points);

  return (
    <section className="chart-card donut-card">
      <div className="chart-head">
        <div>
          <div className="chart-title">{title}</div>
          {sub ? <div className="chart-sub">{sub}</div> : null}
        </div>
        {actions ? <div className="panel-actions">{actions}</div> : null}
      </div>

      {active.length === 0 ? (
        <div className="chart-empty">{emptyState}</div>
      ) : (
        <>
          <div
            className="donut-wrap chart-canvas"
            style={{ height }}
            role="img"
            aria-label={`${title}: total ${formatValue(total)}. ${active.map((entry) => `${entry.name} ${entry.percent}%`).join(', ')}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <defs>
                  {BRAND_SERIES.map((color, index) => (
                    <radialGradient key={color} id={`donut-${uid}-${index}`} cx="50%" cy="42%" r="70%">
                      <stop offset="0%" stopColor={color} stopOpacity={1} />
                      <stop offset="100%" stopColor={color} stopOpacity={0.76} />
                    </radialGradient>
                  ))}
                </defs>
                <Pie
                  data={active}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="64%"
                  outerRadius="89%"
                  paddingAngle={3}
                  cornerRadius={5}
                  stroke="rgba(15,18,31,0.92)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {active.map((entry, index) => (
                    <Cell key={entry.name} fill={`url(#donut-${uid}-${index % BRAND_SERIES.length})`} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip format={formatValue} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center" aria-hidden="true">
              <div className="donut-total">{formatValue(total)}</div>
              <div className="donut-label">{centerLabel}</div>
            </div>
            <div className="donut-orbit" aria-hidden="true" />
          </div>

          <div className="chart-legend donut-legend">
            {active.slice(0, 6).map((entry, index) => (
              <span className="legend-item legend-pill" key={entry.name}>
                <span
                  className="legend-dot"
                  aria-hidden="true"
                  style={{ background: BRAND_SERIES[index % BRAND_SERIES.length] }}
                />
                <span className="legend-name">{entry.name}</span>
                <b>{entry.percent}%</b>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
