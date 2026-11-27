import type { ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { CategoryPoint } from '../../lib/chart-utils';
import { activeCategoryPoints, categoryTotal } from '../../lib/chart-utils';
import ChartTooltip from './ChartTooltip';

export const BRAND_SERIES = ['#6756d9', '#238f91', '#d77d9c', '#8b7ce8', '#4fb3b5', '#e6a3b9', '#a99cf0', '#7bc7c8'];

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
  height = 230,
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
  const active = activeCategoryPoints(points);
  const total = categoryTotal(points);

  return (
    <section className="chart-card">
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
                <Pie
                  data={active}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius="63%"
                  outerRadius="88%"
                  paddingAngle={2.5}
                  stroke="rgba(20,22,35,0.9)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {active.map((entry, index) => (
                    <Cell key={entry.name} fill={BRAND_SERIES[index % BRAND_SERIES.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip format={formatValue} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center" aria-hidden="true">
              <div className="donut-total">{formatValue(total)}</div>
              <div className="donut-label">{centerLabel}</div>
            </div>
          </div>

          <div className="chart-legend">
            {active.slice(0, 6).map((entry, index) => (
              <span className="legend-item" key={entry.name}>
                <span
                  className="legend-dot"
                  aria-hidden="true"
                  style={{ background: BRAND_SERIES[index % BRAND_SERIES.length] }}
                />
                {entry.name}
                <b style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: 'var(--text-main)' }}>
                  {entry.percent}%
                </b>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
