import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../utils/cn';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  backTo,
  className,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  backTo?: { to: string; label: string };
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={cn('flex flex-col gap-5', className)}>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          {backTo ? (
            <Link
              to={backTo.to}
              className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-faint transition-colors hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3" />
              {backTo.label}
            </Link>
          ) : null}
          {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
          <h1 className="font-display text-[30px] leading-[1.05] tracking-[-0.01em] text-ink sm:text-[34px]">{title}</h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}
