/** Animated progress ring built on a conic gradient (no SVG re-render loop). */
export default function ProgressRing({
  percent,
  label,
  centerValue,
  tone = 'teal',
}: {
  percent: number;
  label: string;
  centerValue?: string;
  tone?: 'teal' | 'violet' | 'rose';
}) {
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const color = tone === 'violet' ? 'var(--violet)' : tone === 'rose' ? 'var(--rose)' : 'var(--teal)';

  return (
    <div className="ring-wrap">
      <div
        className="ring"
        role="img"
        aria-label={`${label}: ${safe.toFixed(0)} percent`}
        style={{ background: `conic-gradient(${color} ${safe * 1}%, rgba(255,255,255,0.07) 0)` }}
      >
        <div className="ring-inner">
          <b>{centerValue ?? `${Math.round(safe)}%`}</b>
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}
