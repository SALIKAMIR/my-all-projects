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
  const revenueColor = '#6756d9';
  const profitColor = '#238f91';
  const costColor = '#d77d9c';

  const axisFormat = (value: number) => (value === 0 ? '₹0' : money(value, true));

  return (
    <div className="chart-canvas" style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 12, right: 12, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id={`revenue-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={revenueColor} stopOpacity={0.42} />
              <stop offset="70%" stopColor={revenueColor} stopOpacity={0.06} />
              <stop offset="100%" stopColor={revenueColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="4 6" vertical={false} />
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
            width={54}
            stroke="rgba(255,255,255,0.22)"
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
            strokeWidth={2.2}
            fill={`url(#revenue-${gradientId})`}
            isAnimationActive={false}
            activeDot={{ r: 3.5, strokeWidth: 0 }}
          />
          <Line
            type="monotone"
            dataKey="profit"
            name="Gross profit"
            stroke={profitColor}
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
            activeDot={{ r: 3 }}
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
