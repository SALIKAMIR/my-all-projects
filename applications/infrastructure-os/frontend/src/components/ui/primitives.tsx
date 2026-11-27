import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { statusTone, titleCase } from '@/lib/format';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md';

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'btn-accent border border-transparent font-semibold pressable',
  secondary:
    'bg-surface-panel/80 text-ink hover:bg-surface-hover hover:border-hairline-strong border border-hairline-strong/80 pressable',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-hover hover:text-ink border border-transparent',
  danger: 'bg-danger/12 text-danger hover:bg-danger/20 border border-danger/35',
  subtle: 'accent-soft-bg accent-text border accent-border hover:brightness-125',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-[9px] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        size === 'sm' ? 'h-8 px-2.5 text-[12px]' : 'h-9 px-3.5 text-[13px]'
      } ${buttonStyles[variant]} ${className}`}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-9 w-full rounded-[9px] border border-hairline-strong/80 bg-surface/70 px-3 text-[13px] text-ink shadow-inner shadow-black/20 placeholder:text-ink-faint transition-colors hover:border-hairline-strong focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15 disabled:opacity-60 ${className}`}
    />
  );
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-[9px] border border-hairline-strong/80 bg-surface/70 px-3 py-2 text-[13px] leading-relaxed text-ink placeholder:text-ink-faint transition-colors hover:border-hairline-strong focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15 ${className}`}
    />
  );
}

export function Select({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-9 w-full appearance-none rounded-[9px] border border-hairline-strong/80 bg-surface/70 bg-[linear-gradient(45deg,transparent_50%,#8EA2B7_50%),linear-gradient(135deg,#8EA2B7_50%,transparent_50%)] bg-[position:calc(100%-14px)_50%,calc(100%-9px)_50%] bg-[size:5px_5px,5px_5px] bg-no-repeat px-3 pr-8 text-[13px] text-ink transition-colors hover:border-hairline-strong focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15 ${className}`}
    >
      {children}
    </select>
  );
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className = '',
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
        {label}
        {required ? <span className="ml-1 accent-text">*</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-ink-faint">{hint}</p>
      ) : null}
    </div>
  );
}

export function Badge({
  children,
  tone,
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger' | 'info';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-surface-hover/70 text-ink-muted border-hairline-strong/70',
    positive: 'bg-approve/12 text-approve border-approve/30',
    warning: 'bg-amber-soft text-amber border-amber/30',
    danger: 'bg-danger/12 text-danger border-danger/30',
    info: 'bg-blue-soft text-blue border-blue/30',
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-[1px] text-[10.5px] font-medium leading-[16px] tracking-[0.01em] ${tones[tone ?? 'neutral']} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: unknown }) {
  const value = String(status ?? '—');
  const tone = statusTone(value);
  const dot = {
    neutral: 'bg-ink-faint',
    positive: 'bg-approve',
    warning: 'bg-amber',
    danger: 'bg-danger',
    info: 'bg-blue',
  }[tone];
  return (
    <Badge tone={tone}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {titleCase(value)}
    </Badge>
  );
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`panel ${className}`}>{children}</div>;
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className = '',
  bodyClassName = 'p-4',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`panel overflow-hidden ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/70 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-[13px] font-semibold text-ink">{title}</h2>
          {subtitle ? <p className="mt-0.5 truncate text-[11px] text-ink-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
  icon,
  accent,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  icon?: ReactNode;
  accent?: string;
}) {
  const toneColor = {
    default: 'var(--accent)',
    positive: '#32B77D',
    warning: '#F2942B',
    danger: '#F06A72',
  }[tone];
  const valueColor = {
    default: 'text-ink',
    positive: 'text-approve',
    warning: 'text-amber',
    danger: 'text-danger',
  }[tone];

  return (
    <div
      className="panel stat-rail relative flex flex-col gap-2 overflow-hidden px-4 py-3.5"
      style={{ ['--stat-accent' as string]: accent ?? toneColor }}
    >
      <span
        className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-[0.13] blur-2xl"
        style={{ background: accent ?? toneColor }}
        aria-hidden
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</p>
        {icon ? (
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/5"
            style={{ background: `color-mix(in srgb, ${accent ?? toneColor} 14%, transparent)`, color: accent ?? toneColor }}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className={`metric-value numeric text-[26px] font-semibold ${valueColor}`}>{value}</p>
      {hint ? <p className="text-[11px] leading-relaxed text-ink-faint">{hint}</p> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-ink-muted" role="status">
      <span className="relative flex h-9 w-9 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-hairline" />
        <Loader2 className="h-4 w-4 animate-spin accent-text" aria-hidden />
      </span>
      <span className="text-[12px] tracking-wide">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-hairline-strong/70 bg-surface-raised/30 px-6 py-12 text-center">
      <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-hairline-strong/70 bg-surface-panel text-ink-muted">
        <span className="absolute inset-0 rounded-xl opacity-40 blur-md accent-soft-bg" aria-hidden />
        {icon ?? (
          <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden>
            <rect x="1" y="2" width="20" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="M1 6h20M4 9h4M4 12h7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        )}
      </div>
      <div>
        <p className="text-[13px] font-semibold text-ink">{title}</p>
        {description ? <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-ink-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="relative flex flex-col gap-4 border-b border-hairline/70 pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
        <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[28px]">{title}</h1>
        {description ? (
          <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-ink-muted">{description}</p>
        ) : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-ink-faint">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 no-print">{actions}</div> : null}
      <span className="pointer-events-none absolute -bottom-px left-0 h-px w-24 accent-gradient opacity-70" aria-hidden />
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-[11px] border border-hairline/80 bg-surface-raised/60 p-1 scroll-thin"
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={`relative whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px] transition-all duration-150 ${
              active
                ? 'bg-surface-hover text-ink shadow-sm shadow-black/30'
                : 'text-ink-muted hover:bg-surface-hover/50 hover:text-ink-soft'
            }`}
          >
            {tab.label}
            {tab.count !== undefined ? (
              <span
                className={`ml-1.5 rounded px-1 text-[10px] ${active ? 'accent-soft-bg accent-text' : 'bg-surface-hover text-ink-faint'}`}
              >
                {tab.count}
              </span>
            ) : null}
            {active ? <span className="absolute inset-x-2 -bottom-[1px] h-[2px] rounded-full accent-gradient" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = 'accent',
  size = 'md',
}: {
  value: number;
  tone?: 'accent' | 'positive' | 'warning' | 'danger' | 'amber';
  size?: 'sm' | 'md';
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const fills = {
    accent: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
    positive: 'linear-gradient(90deg, #239B68, #53D69B)',
    warning: 'linear-gradient(90deg, #D97914, #FFC36E)',
    amber: 'linear-gradient(90deg, #D97914, #FFC36E)',
    danger: 'linear-gradient(90deg, #C94A36, #FF8585)',
  };
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-white/[0.07] ${size === 'sm' ? 'h-1' : 'h-1.5'}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${clamped}%`, backgroundImage: fills[tone], boxShadow: '0 0 10px rgba(255,255,255,0.12)' }}
      />
    </div>
  );
}

export function Toolbar({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-hairline/70 bg-surface-raised/50 px-2 py-1.5 ${className}`}
    >
      {children}
    </div>
  );
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger" role="alert">
      {message}
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2">
      <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-faint">{label}</dt>
      <dd className="numeric text-[12.5px] text-ink-soft">{children ?? '—'}</dd>
    </div>
  );
}
