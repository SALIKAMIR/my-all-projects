import { useId } from 'react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RevenuePoint } from '../../lib/chart-utils';
import ChartTooltip from './ChartTooltip';
import { money } from '../../lib/format';

/** Revenue and profit trend built from the dashboard `revenueSeries` contract. */
export default function RevenueChart({
  data,
  height = 268,
  formatValue,
  showCost = false,
}: {
  data: RevenuePoint[];
  height?: number;
  formatValue: (value: number) => string;
  showCost?: boolean;
}) {
  const gradientId = useId().replace(/[:]/g, '');
  const revenueColor = '#7764ef';
  const profitColor = '#2aa7a9';
  const costColor = '#e58aa8';

  const axisFormat = (value: number) => (value === 0 ? '₹0' : money(value, true));

  return (
    <div className="chart-canvas" style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 16, right: 18, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id={`revenue-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={revenueColor} stopOpacity={0.52} />
              <stop offset="62%" stopColor={revenueColor} stopOpacity={0.12} />
              <stop offset="100%" stopColor={revenueColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.065)" strokeDasharray="3 7" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            stroke="rgba(255,255,255,0.22)"
            fontSize={10}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            width={56}
            stroke="rgba(255,255,255,0.2)"
            fontSize={10}
            tickFormatter={axisFormat}
          />
          <Tooltip
            cursor={{ stroke: 'rgba(255,255,255,0.18)', strokeDasharray: '4 4' }}
            content={<ChartTooltip format={formatValue} />}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            name="Revenue"
            stroke={revenueColor}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill={`url(#revenue-${gradientId})`}
            isAnimationActive={false}
            activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#1a1d30' }}
          />
          <Line
            type="monotone"
            dataKey="profit"
            name="Gross profit"
            stroke={profitColor}
            strokeWidth={2.1}
            strokeLinecap="round"
            dot={false}
            isAnimationActive={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#1a1d30' }}
          />
          {showCost ? (
            <Line
              type="monotone"
              dataKey="cost"
              name="Cost of goods"
              stroke={costColor}
              strokeWidth={1.4}
              strokeDasharray="4 4"
              dot={false}
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
