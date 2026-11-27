import { money } from '../../lib/format';

type PayloadItem = {
  name?: string | number;
  value?: number | string | null;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
};

/** Glass tooltip shared by every chart. Values are real API numbers. */
export default function ChartTooltip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: PayloadItem[];
  label?: string | number;
  format?: (value: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const formatValue = format ?? ((value: number) => money(value));

  return (
    <div className="chart-tooltip" role="status">
      {label !== undefined && label !== null ? <div className="tt-label">{label}</div> : null}
      {payload.map((entry, index) => (
        <div className="tt-row" key={`${entry.dataKey ?? entry.name ?? index}`}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                borderRadius: 2,
                background: entry.color ?? 'var(--violet)',
                display: 'inline-block',
              }}
            />
            {entry.name}
          </span>
          <b>{formatValue(Number(entry.value) || 0)}</b>
        </div>
      ))}
    </div>
  );
}
