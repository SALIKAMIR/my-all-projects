import React, { forwardRef } from 'react';

interface ButtonBaseProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonBaseProps>(
  ({ variant = 'primary', size = 'md', loading, leftIcon, rightIcon, className, disabled, children, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center rounded-md border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--color-esenziat-text)] transition-colors hover:bg-[var(--color-esenziat-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-essenziat-accent)] disabled:opacity-50 disabled:cursor-not-allowed';
    const variants = {
      primary: 'bg-[var(--color-essenziat-accent)] text-[#0b0d0f] border-[var(--color-essenziat-accent)] hover:bg-[#b3d435]',
      secondary: 'bg-[var(--color-esenziat-surface-2)] text-[var(--color-esenziat-text)] border-[var(--color-esenziat-border)]',
      ghost: 'bg-transparent text-[var(--color-esenziat-text-muted)] border-0 hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)]',
      danger: 'bg-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)] text-white hover:opacity-90',
    };
    const sizes = {
      sm: 'h-8 px-2 text-xs',
      md: 'h-9 px-3 text-sm',
      lg: 'h-10 px-4 text-sm',
    };
    return (
      <button
        ref={ref}
        className={`${base} ${variants[variant]} ${sizes[size]} ${className || ''}`}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-opacity-30 border-t-current" /> : leftIcon ? <span className="mr-2">{leftIcon}</span> : null}
        {children}
        {rightIcon && <span className="ml-2">{rightIcon}</span>}
      </button>
    );
  },
);
Button.displayName = 'Button';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(({ label, error, hint, className, id, ...props }, ref) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={inputId} className="text-sm font-medium text-[var(--color-esenziat-text)]">{label}</label>}
      <input
        ref={ref}
        id={inputId}
        className={`rounded-md border bg-[var(--color-esenziat-surface)] px-3 py-2 text-sm text-[var(--color-esenziat-text)] placeholder:text-[var(--color-esenziat-text-muted)] border-[var(--color-esenziat-border)] focus:outline-none focus:ring-2 focus:ring-[var(--color-essenziat-accent)] focus:border-[var(--color-essenziat-accent)] ${error ? 'border-[var(--color-esenziat-error)]' : ''} ${className || ''}`}
        {...props}
      />
      {error && <span className="text-xs text-[var(--color-esenziat-error)]">{error}</span>}
      {hint && !error && <span className="text-xs text-[var(--color-esenziat-text-muted)]">{hint}</span>}
    </div>
  );
});
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: { value: string; label: string }[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(({ label, error, hint, options, className, id, ...props }, ref) => {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={selectId} className="text-sm font-medium text-[var(--color-esenziat-text)]">{label}</label>}
      <select
        ref={ref}
        id={selectId}
        className={`rounded-md border bg-[var(--color-esenziat-surface)] px-3 py-2 text-sm text-[var(--color-esenziat-text)] border-[var(--color-esenziat-border)] focus:outline-none focus:ring-2 focus:ring-[var(--color-essenziat-accent)] focus:border-[var(--color-essenziat-accent)] ${error ? 'border-[var(--color-esenziat-error)]' : ''} ${className || ''}`}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {error && <span className="text-xs text-[var(--color-esenziat-error)]">{error}</span>}
      {hint && !error && <span className="text-xs text-[var(--color-esenziat-text-muted)]">{hint}</span>}
    </div>
  );
});
Select.displayName = 'Select';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'outlined';
}

export const Card = forwardRef<HTMLDivElement, CardProps>(({ variant = 'default', className, children, ...props }, ref) => {
  const variants = {
    default: 'bg-[var(--color-esenziat-surface)] border border-[var(--color-esenziat-border)]',
    elevated: 'bg-[var(--color-esenziat-surface)] border border-[var(--color-esenziat-border)] shadow-lg',
    outlined: 'bg-transparent border border-[var(--color-esenziat-border)]',
  };
  return (
    <div ref={ref} className={`rounded-xl p-5 ${variants[variant]} ${className || ''}`} {...props}>
      {children}
    </div>
  );
});
Card.displayName = 'Card';

export interface TableProps extends React.HTMLAttributes<HTMLTableElement> {
  className?: string;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(({ className, children, ...props }, ref) => (
  <table ref={ref} className={`w-full border-collapse text-sm ${className || ''}`} {...props}>
    {children}
  </table>
));
Table.displayName = 'Table';

export const TableHead = forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, children, ...props }, ref) => (
  <thead ref={ref} className={`bg-[var(--color-esenziat-surface-2)] ${className || ''}`} {...props}>
    {children}
  </thead>
));
TableHead.displayName = 'TableHead';

export const TableBody = forwardRef<HTMLTableSectionElement, React.HTMLAttributes<HTMLTableSectionElement>>(({ className, children, ...props }, ref) => (
  <tbody ref={ref} className={`divide-y divide-[var(--color-esenziat-border)] ${className || ''}`} {...props}>
    {children}
  </tbody>
));
TableBody.displayName = 'TableBody';

export const TableCell = forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement> & React.TdHTMLAttributes<HTMLTableCellElement>>(({ className, children, ...props }, ref) => (
  <td ref={ref} className={`px-3 py-2.5 text-[var(--color-esenziat-text)] align-middle ${className || ''}`} {...props}>
    {children}
  </td>
));
TableCell.displayName = 'TableCell';

export const TableHeadCell = forwardRef<HTMLTableCellElement, React.ThHTMLAttributes<HTMLTableCellElement>>(({ className, children, ...props }, ref) => (
  <th ref={ref} className={`px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[var(--color-esenziat-text-muted)] ${className || ''}`} {...props}>
    {children}
  </th>
));
TableHeadCell.displayName = 'TableHeadCell';

export interface BadgeProps {
  variant?: 'default' | 'accent' | 'warn' | 'error' | 'success';
  className?: string;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps & React.HTMLAttributes<HTMLSpanElement>>(({ variant = 'default', className, children, ...props }, ref) => {
  const variants = {
    default: 'bg-[var(--color-esenziat-surface-2)] text-[var(--color-esenziat-text-muted)]',
    accent: 'bg-[var(--color-essenziat-accent-soft)] text-[var(--color-essenziat-accent)]',
    warn: 'bg-rgba(245,165,66,0.15) text-[var(--color-esenziat-warn)]',
    error: 'bg-rgba(244,93,93,0.15) text-[var(--color-esenziat-error)]',
    success: 'bg-rgba(70,194,99,0.15) text-[var(--color-essenziat-success)]',
  };
  return (
    <span ref={ref} className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${variants[variant]} ${className || ''}`} {...props}>
      {children}
    </span>
  );
});
Badge.displayName = 'Badge';

export interface TabsProps {
  tabs: { value: string; label: string; count?: number }[];
  value: string;
  onChange: (value: string) => void;
}

export function Tabs({ tabs, value, onChange, className, children }: TabsProps & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex border-b border-[var(--color-esenziat-border)] gap-1 ${className || ''}`}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
            value === t.value ? 'border-[var(--color-essenziat-accent)] text-[var(--color-esenziat-text)]' : 'border-transparent text-[var(--color-esenziat-text-muted)] hover:text-[var(--color-esenziat-text)]'
          }`}
        >
          {t.label}
          {t.count != null && <span className="ml-2 text-xs opacity-60">({t.count})</span>}
        </button>
      ))}
      {children}
    </div>
  );
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-lg rounded-xl bg-[var(--color-esenziat-surface)] border border-[var(--color-esenziat-border)] shadow-2xl">
        {title && <div className="flex items-center justify-between border-b border-[var(--color-esenziat-border)] px-5 py-3">
          <h3 className="text-base font-semibold text-[var(--color-esenziat-text)]">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-[var(--color-esenziat-text-muted)] hover:bg-[var(--color-esenziat-surface-2)] hover:text-[var(--color-esenziat-text)]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>}
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-[var(--color-esenziat-border)] px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export interface ToastProps {
  message: string;
  type?: 'info' | 'success' | 'error' | 'warn';
  onClose: () => void;
}

export function Toast({ message, type = 'info', onClose }: ToastProps) {
  const colors = {
    info: 'border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] text-[var(--color-esenziat-text)]',
    success: 'border-[var(--color-essenziat-success)] bg-rgba(70,194,99,0.1) text-[var(--color-essenziat-success)]',
    error: 'border-[var(--color-esenziat-error)] bg-rgba(244,93,93,0.1) text-[var(--color-esenziat-error)]',
    warn: 'border-[var(--color-esenziat-warn)] bg-rgba(245,165,66,0.1) text-[var(--color-esenziat-warn)]',
  };
  return (
    <div className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg ${colors[type]}`}>
      <span className="flex-1">{message}</span>
      <button type="button" onClick={onClose} className="rounded-md p-1 hover:bg-black/10">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
      </button>
    </div>
  );
}

export function Empty({ message, action }: { message: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="rounded-full bg-[var(--color-esenziat-surface-2)] p-3">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-esenziat-text-muted)]"><path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
      </div>
      <p className="mt-3 text-sm text-[var(--color-esenziat-text-muted)]">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-[var(--color-esenziat-surface-2)] ${className || ''}`} />;
}
