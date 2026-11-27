import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, CornerDownLeft } from 'lucide-react';
import { api } from '@/lib/api';

interface ResultItem {
  id: string;
  title: string;
  subtitle: string | null;
  link: string;
  group: string;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<{ group: string; items: ResultItem[] }[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery('');
      setGroups([]);
      setActive(0);
      setError(null);
      return;
    }
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setGroups([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await api.get<{ groups: { group: string; items: ResultItem[] }[] }>(
          `/api/search?q=${encodeURIComponent(query.trim())}`,
          controller.signal,
        );
        setGroups(data.groups);
        setActive(0);
        setError(null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const flat = groups.flatMap((group) => group.items);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((current) => Math.min(flat.length - 1, current + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((current) => Math.max(0, current - 1));
      }
      if (event.key === 'Enter' && flat[active]) {
        event.preventDefault();
        navigate(flat[active].link);
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, flat, active, navigate, onClose]);

  if (!open) return null;

  let index = -1;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-[3px] no-print"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
        className="animate-scale-in w-full max-w-2xl overflow-hidden rounded-[14px] border border-hairline-strong bg-surface-raised shadow-[0_40px_90px_-40px_rgba(0,0,0,0.95)]"
      >
        <span className="block h-px w-full accent-gradient opacity-70" aria-hidden />
        <div className="flex items-center gap-2 border-b border-hairline px-4">
          <Search className="h-4 w-4 accent-text" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects, drawings, documents, invoices, RFIs…"
            className="h-[52px] w-full bg-transparent text-[13.5px] text-ink placeholder:text-ink-faint focus:outline-none"
            aria-label="Search"
          />
          <kbd className="shrink-0 rounded border border-hairline-strong bg-surface-panel/70 px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
            Esc
          </kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto py-2 scroll-thin">
          {query.trim().length < 2 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">
              Type at least two characters. Results respect your permissions.
            </p>
          ) : loading ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">Searching…</p>
          ) : error ? (
            <p className="px-4 py-6 text-center text-xs text-danger">{error}</p>
          ) : flat.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-ink-muted">No matching records you can access.</p>
          ) : (
            groups.map((group) => (
              <div key={group.group} className="mb-1">
                <p className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                  {group.group}
                </p>
                {group.items.map((item) => {
                  index += 1;
                  const isActive = index === active;
                  return (
                    <button
                      key={`${group.group}-${item.id}`}
                      type="button"
                      onMouseEnter={() => setActive(index)}
                      onClick={() => {
                        navigate(item.link);
                        onClose();
                      }}
                      className={`relative flex w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors ${
                        isActive ? 'bg-surface-hover' : 'hover:bg-surface-hover/50'
                      }`}
                    >
                      {isActive ? (
                        <span className="absolute inset-y-1 left-0 w-[2px] rounded-full accent-gradient" aria-hidden />
                      ) : null}
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] text-ink">{item.title}</span>
                        {item.subtitle ? (
                          <span className="block truncate text-[11px] text-ink-muted">{item.subtitle}</span>
                        ) : null}
                      </span>
                      {isActive ? <CornerDownLeft className="h-3.5 w-3.5 shrink-0 accent-text" /> : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
