import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, RotateCcw } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton-shimmer rounded-md', className)} />;
}

export function LoadingBlock({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'px-6 py-10' : 'px-6 py-16', className)}>
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-[#faf8f5] text-faint">
        {icon ?? <Inbox className="h-4.5 w-4.5" />}
      </div>
      <p className="text-[13.5px] font-medium text-ink">{title}</p>
      {description ? <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#eadad6] bg-[#f6e8e5] text-critical">
        <AlertTriangle className="h-4.5 w-4.5" />
      </div>
      <p className="text-[13.5px] font-medium text-ink">Something went wrong</p>
      <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-muted">
        {message ?? 'We could not load this data. Please try again.'}
      </p>
      {onRetry ? (
        <Button className="mt-5" size="sm" onClick={onRetry} icon={<RotateCcw className="h-3.5 w-3.5" />}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function InlineNotice({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'info' | 'caution' | 'critical' | 'positive';
  className?: string;
}) {
  const styles = {
    neutral: 'border-line bg-[#faf8f5] text-muted',
    info: 'border-[#dbe2e9] bg-[#f1f4f7] text-[#4f5c6b]',
    caution: 'border-[#eadfc9] bg-[#f9f3e7] text-[#7f6428]',
    critical: 'border-[#ecd6d1] bg-[#f9ece9] text-[#8d453b]',
    positive: 'border-[#d9e4da] bg-[#eef4ee] text-[#4c6a53]',
  }[tone];
  return <div className={cn('rounded-[10px] border px-3.5 py-2.5 text-[12px] leading-relaxed', styles, className)}>{children}</div>;
}
