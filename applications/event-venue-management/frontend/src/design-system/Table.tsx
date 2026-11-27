import type { ReactNode, ThHTMLAttributes } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './Button';

export function TableShell({ children, className, footer }: { children: ReactNode; className?: string; footer?: ReactNode }) {
  return (
    <div className={cn('card-surface overflow-hidden', className)}>
      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">{children}</table>
      </div>
      {footer ? <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3">{footer}</div> : null}
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-[#faf8f5]">{children}</thead>;
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-line/80">{children}</tbody>;
}

export function TR({
  children,
  className,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <tr
      className={cn('group transition-colors duration-150 hover:bg-[#faf8f5]', onClick && 'cursor-pointer', className)}
      onClick={onClick}
    >
      {children}
    </tr>
  );
}

export function TH({ children, className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn('whitespace-nowrap px-5 py-2.5 text-[10.5px] font-medium uppercase tracking-[0.09em] text-faint', className)}
      {...props}
    >
      {children}
    </th>
  );
}

export function TD({ children, className, colSpan }: { children: ReactNode; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn('px-5 py-3.5 align-middle text-[13px] text-ink', className)}>
      {children}
    </td>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  label = 'records',
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  label?: string;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <>
      <p className="text-[12px] text-muted">
        {from}–{to} of {total} {label}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <span className="px-1 text-[12px] text-faint">
          {page} / {lastPage}
        </span>
        <Button size="sm" variant="ghost" onClick={() => onPageChange(page + 1)} disabled={page >= lastPage} aria-label="Next page">
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-1 opacity-70 transition-opacity group-hover:opacity-100">{children}</div>;
}
