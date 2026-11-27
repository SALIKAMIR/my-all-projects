import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Tone } from '../lib/format';

/* ---------------- Metric / KPI Stat Card ---------------- */
export function Stat({
  label,
  value,
  suffix,
  sub,
  delta,
  deltaDir = 'up',
  icon,
  spark,
}: {
  label: string;
  value: ReactNode;
  suffix?: string;
  sub?: ReactNode;
  delta?: string;
  deltaDir?: 'up' | 'down' | 'flat';
  icon?: ReactNode;
  tone?: Tone;
  spark?: number[];
}) {
  return (
    <div className="stat">
      <div className="stat-head">
        {icon ? <div className="stat-icon">{icon}</div> : null}
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">
        {value}
        {suffix ? <small>{suffix}</small> : null}
      </div>
      {sub || delta ? (
        <div className="stat-foot">
          <span className="stat-sub">{sub}</span>
          {delta ? <span className={`stat-delta ${deltaDir}`}>{delta}</span> : null}
        </div>
      ) : null}
      {spark ? <Sparkline values={spark} /> : null}
    </div>
  );
}

export function Sparkline({
  values,
  height = 26,
  tone = 'violet',
}: {
  values: number[];
  height?: number;
  tone?: 'violet' | 'teal' | 'rose';
}) {
  if (!values.length) return null;
  const width = 100;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const color = tone === 'teal' ? 'var(--teal)' : tone === 'rose' ? 'var(--rose)' : 'var(--violet)';
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1 || 1)) * width;
      const y = height - ((value - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height, marginTop: 8 }} preserveAspectRatio="none" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        points={points}
      />
    </svg>
  );
}

/* ---------------- Badge Component ---------------- */
export function Badge({
  children,
  tone,
  className = '',
  solid,
}: {
  children: ReactNode;
  tone?: string;
  className?: string;
  solid?: boolean;
}) {
  const isDanger = tone === 'rose' || tone === 'danger' || tone === 'out';
  const isWarning = tone === 'amber' || tone === 'warning' || tone === 'low';
  const isActive = tone === 'emerald' || tone === 'active' || tone === 'healthy';

  const badgeClass = isDanger ? 'danger' : isWarning ? 'warning' : isActive ? 'active' : '';
  return <span className={`badge ${badgeClass} ${solid ? 'solid' : ''} ${className}`}>{children}</span>;
}

/* ---------------- Panel Container ---------------- */
export function Panel({
  title,
  sub,
  actions,
  children,
  flush = false,
  className = '',
  tone,
  style,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
  tone?: string;
  style?: React.CSSProperties;
}) {
  return (
    <section className={`panel ${className}`} style={style}>
      {title || actions ? (
        <div className="panel-head">
          <div style={{ minWidth: 0 }}>
            <div className="panel-title">{title}</div>
            {sub ? <div className="panel-sub">{sub}</div> : null}
          </div>
          {actions ? <div className="panel-actions">{actions}</div> : null}
        </div>
      ) : null}
      <div className={flush ? 'panel-flush' : 'panel-body'}>{children}</div>
    </section>
  );
}

/* ---------------- Modal / Glass Dialog ---------------- */
export function Modal({
  open,
  onClose,
  title,
  sub,
  size = 'md',
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  sub?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  footer?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const node = ref.current;

    const getFocusable = () =>
      Array.from(
        node?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    const first = getFocusable()[0];
    (first ?? node)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (!items.length) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    };

    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && closeRef.current()}>
      <div ref={ref} className={`modal ${size}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="modal-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="modal-title" id={titleId}>
              {title}
            </h3>
            {sub ? <div className="modal-sub">{sub}</div> : null}
          </div>
          <button type="button" className="modal-close" onClick={() => closeRef.current()} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ---------------- Field Component ---------------- */
export function Field({
  label,
  children,
  className = '',
  span,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  span?: boolean;
}) {
  return (
    <div className={`field ${span ? 'span-2' : ''} ${className}`}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

/* ---------------- Skeleton Rows & Empty States ---------------- */
export function SkeletonRows({ rows = 3, height = 40 }: { rows?: number; height?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12 }} aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 14px',
        borderRadius: 12,
        border: '1px solid rgba(var(--rose-rgb), 0.32)',
        background: 'rgba(var(--rose-rgb), 0.12)',
        color: '#f4c3d2',
        fontSize: 12.5,
      }}
    >
      <span>{message}</span>
      {onRetry ? (
        <button className="btn sm danger" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function Empty({ icon, title, sub, action }: { icon?: ReactNode; title: string; sub?: string; action?: ReactNode }) {
  return <EmptyState icon={icon} title={title} sub={sub} action={action} />;
}

export function EmptyState({
  icon,
  title,
  sub,
  action,
}: {
  icon?: ReactNode;
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon ? <div className="empty-state__icon">{icon}</div> : null}
      <div className="empty-state__title">{title}</div>
      {sub ? <p className="empty-state__sub">{sub}</p> : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}
