import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useMotion } from '../../providers/MotionProvider';

function useCountUp(target: number, duration = 900) {
  const { preference } = useMotion();
  const [value, setValue] = useState(0);
  const previous = useRef(0);

  useEffect(() => {
    const safeTarget = Number.isFinite(target) ? target : 0;
    const reduceMotion = preference === 'off';

    if (reduceMotion) {
      previous.current = safeTarget;
      setValue(safeTarget);
      return;
    }

    const from = previous.current;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(from + (safeTarget - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        previous.current = safeTarget;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, preference]);

  return value;
}

export function Sparkline({ values, tone = 'violet' }: { values: number[]; tone?: 'violet' | 'teal' | 'rose' }) {
  if (!values.length) return null;
  const width = 120;
  const height = 26;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const color = tone === 'teal' ? '#238f91' : tone === 'rose' ? '#d77d9c' : '#8b7ce8';
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1 || 1)) * width;
      const y = height - ((value - min) / range) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      className="metric-spark"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <polygon points={`0,${height} ${points} ${width},${height}`} fill={color} opacity="0.1" />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        points={points}
      />
    </svg>
  );
}

/**
 * Glass KPI card with a real animated count-up. Values, deltas and notes are
 * always supplied from API data; nothing is generated in the component.
 */
export default function MetricCard({
  label,
  value,
  icon,
  note,
  delta,
  spark,
  tone = 'violet',
  format = (n) => Math.round(n).toLocaleString('en-IN'),
  tooltip,
}: {
  label: string;
  value: number;
  icon: ReactNode;
  note?: string;
  delta?: number | null;
  spark?: number[];
  tone?: 'violet' | 'teal' | 'rose';
  format?: (value: number) => string;
  tooltip?: string;
}) {
  const animated = useCountUp(value);
  const finalText = format(value);
  const direction = delta === null || delta === undefined ? 'flat' : delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

  return (
    <article className="metric-card" data-tone={tone} title={tooltip}>
      <div className="metric-head">
        <span className="metric-label">{label}</span>
        <span className="metric-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="metric-value" aria-hidden="true">
        {format(animated)}
      </div>
      <span className="sr-only">
        {label}: {finalText}
      </span>
      <div className="metric-foot">
        {note ? <span className="metric-note">{note}</span> : <span />}
        {direction !== 'flat' && delta !== null && delta !== undefined ? (
          <span className={`metric-delta ${direction}`}>
            {direction === 'up' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
            {delta > 0 ? '+' : ''}
            {delta}%
          </span>
        ) : delta === null ? (
          <span className="metric-delta flat">no prior period</span>
        ) : null}
      </div>
      {spark && spark.length > 1 ? <Sparkline values={spark} tone={tone} /> : null}
    </article>
  );
}
