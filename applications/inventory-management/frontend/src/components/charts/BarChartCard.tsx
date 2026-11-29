import { useId, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTooltip from './ChartTooltip';
import { BRAND_SERIES } from './DonutChartCard';

export type BarPoint = { label: string; value: number; secondary?: number };

/** Brand-consistent vertical or horizontal bar chart card. */
export default function BarChartCard({
  title,
  sub,
  data,
  formatValue,
  horizontal = false,
  height = 260,
  actions,
  emptyState,
  valueName = 'Value',
}: {
  title: string;
  sub?: string;
  data: BarPoint[];
  formatValue: (value: number) => string;
  horizontal?: boolean;
  height?: number;
  actions?: ReactNode;
  emptyState?: ReactNode;
  valueName?: string;
}) {
  const uid = useId().replace(/[:]/g, '');
  const hasValues = data.some((point) => point.value > 0);
  const compact = (value: number) => {
    if (Math.abs(value) >= 100000) return `${(value / 100000).toFixed(value >= 1000000 ? 0 : 1)}L`;
    if (Math.abs(value) >= 1000) return `${Math.round(value / 1000)}k`;
    return String(value);
  };

  return (
    <section className="chart-card">
      <div className="chart-head">
        <div>
          <div className="chart-title">{title}</div>
          {sub ? <div className="chart-sub">{sub}</div> : null}
        </div>
        {actions ? <div className="panel-actions">{actions}</div> : null}
      </div>

      {!hasValues ? (
        <div className="chart-empty">{emptyState}</div>
      ) : (
        <div
          className="chart-body chart-canvas"
          style={{ height }}
          role="img"
          aria-label={`${title}${sub ? `. ${sub}` : ''}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout={horizontal ? 'vertical' : 'horizontal'}
              margin={{ top: 10, right: horizontal ? 26 : 10, left: horizontal ? 6 : -8, bottom: 0 }}
              barCategoryGap={horizontal ? '28%' : '32%'}
            >
              <defs>
                {BRAND_SERIES.map((color, index) => (
                  <linearGradient
                    key={color}
                    id={`bar-${uid}-${index}`}
                    x1="0"
                    y1="0"
                    x2={horizontal ? '1' : '0'}
                    y2={horizontal ? '0' : '1'}
                  >
                    <stop offset="0%" stopColor={color} stopOpacity={0.98} />
                    <stop offset="72%" stopColor={color} stopOpacity={0.7} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.38} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                stroke="rgba(255,255,255,0.065)"
                strokeDasharray="3 7"
                horizontal={!horizontal}
                vertical={horizontal}
              />
              {horizontal ? (
                <>
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.2)"
                    tickFormatter={compact}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={116}
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.34)"
                    tickFormatter={(value: string) => (value.length > 18 ? `${value.slice(0, 17)}…` : value)}
                  />
                </>
              ) : (
                <>
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.2)"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.2)"
                    tickFormatter={compact}
                  />
                </>
              )}
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.045)', radius: 8 }}
                content={<ChartTooltip format={formatValue} />}
              />
              <Bar
                dataKey="value"
                name={valueName}
                radius={horizontal ? [0, 7, 7, 0] : [7, 7, 2, 2]}
                maxBarSize={horizontal ? 22 : 54}
                background={{ fill: 'rgba(255,255,255,0.035)', radius: 7 }}
                isAnimationActive={false}
              >
                {data.map((point, index) => (
                  <Cell
                    key={`${point.label}-${index}`}
                    fill={`url(#bar-${uid}-${index % BRAND_SERIES.length})`}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth={0.5}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
