import type { ReactNode } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Inbox } from 'lucide-react';
import { Button } from './primitives';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
  sortable?: boolean;
}

export function DataTable<T extends { id?: string }>({
  columns,
  rows,
  loading = false,
  empty,
  onRowClick,
  sort,
  dir,
  onSort,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  sort?: string;
  dir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  rowKey?: (row: T) => string;
}) {
  if (loading) {
    return (
      <div className="divide-y divide-hairline/50" role="status" aria-label="Loading records">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 px-4 py-3">
            <span className="skeleton h-3 w-16" />
            <span className="skeleton h-3 flex-1" />
            <span className="skeleton h-3 w-24" />
            <span className="skeleton h-3 w-16" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="data-table w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="text-left">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={{ width: column.width }}
                className={`whitespace-nowrap border-b border-hairline/80 px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted ${
                  column.align === 'right' ? 'text-right' : column.align === 'center' ? 'text-center' : ''
                }`}
              >
                {column.sortable && onSort ? (
                  <button
                    type="button"
                    onClick={() => onSort(column.key)}
                    className={`inline-flex items-center gap-1 transition-colors hover:text-ink ${
                      sort === column.key ? 'text-ink' : ''
                    } ${column.align === 'right' ? 'flex-row-reverse' : ''}`}
                  >
                    {column.label}
                    {sort === column.key ? (
                      dir === 'asc' ? (
                        <ChevronUp className="h-3 w-3 accent-text" />
                      ) : (
                        <ChevronDown className="h-3 w-3 accent-text" />
                      )
                    ) : (
                      <ChevronsUpDown className="h-3 w-3 opacity-40" />
                    )}
                  </button>
                ) : (
                  column.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-12 text-center">
                {empty ?? (
                  <span className="inline-flex flex-col items-center gap-2 text-ink-faint">
                    <Inbox className="h-5 w-5" />
                    <span className="text-[12px]">No records yet.</span>
                  </span>
                )}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr
                key={rowKey ? rowKey(row) : (row.id ?? String(index))}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter') onRowClick(row);
                      }
                    : undefined
                }
                className={`border-b border-hairline/45 text-ink-soft last:border-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]/40 ${
                  onRowClick ? 'cursor-pointer' : ''
                }`}
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-[10px] align-middle ${
                      column.align === 'right' ? 'tabular text-right' : column.align === 'center' ? 'text-center' : ''
                    }`}
                  >
                    {column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({
  page,
  limit,
  total,
  onPage,
}: {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit) return <p className="px-3 py-2 text-[11px] text-ink-faint">{total} record(s)</p>;
  return (
    <div className="flex items-center justify-between border-t border-hairline/60 px-3 py-2 text-[11px] text-ink-muted">
      <span className="numeric">
        {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="tabular px-2">
          {page} / {pages}
        </span>
        <Button size="sm" variant="ghost" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
