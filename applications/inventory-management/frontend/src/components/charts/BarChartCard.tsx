import type { ReactNode } from 'react';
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
  const hasValues = data.some((point) => point.value > 0);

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
              margin={{ top: 8, right: horizontal ? 22 : 8, left: horizontal ? 6 : -10, bottom: 0 }}
              barCategoryGap={horizontal ? '24%' : '34%'}
            >
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="4 6"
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
                    stroke="rgba(255,255,255,0.22)"
                    tickFormatter={(value: number) => {
                      if (Math.abs(value) >= 100000) return `${Math.round(value / 1000)}k`;
                      if (Math.abs(value) >= 1000) return `${Math.round(value / 1000)}k`;
                      return String(value);
                    }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={112}
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.28)"
                  />
                </>
              ) : (
                <>
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.22)"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={52}
                    fontSize={10}
                    stroke="rgba(255,255,255,0.22)"
                    tickFormatter={(value: number) => (Math.abs(value) >= 1000 ? `${Math.round(value / 1000)}k` : String(value))}
                  />
                </>
              )}
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTooltip format={formatValue} />} />
              <Bar
                dataKey="value"
                name={valueName}
                radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]}
                isAnimationActive={false}
              >
                {data.map((point, index) => (
                  <Cell key={`${point.label}-${index}`} fill={BRAND_SERIES[index % BRAND_SERIES.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
