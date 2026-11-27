import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Search, X, Users, Briefcase, CheckSquare, Building2, CornerDownLeft } from 'lucide-react';
import { apiRequest } from '../services/api';

export interface SearchResult {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  tab: string;
}

interface GlobalSearchProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const typeIcon: Record<string, React.ComponentType<{ className?: string }>> = {
  Employee: Users,
  Project: Briefcase,
  Task: CheckSquare,
  Department: Building2,
};

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ open, onClose, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setError(null);
      setActiveIndex(0);
      const id = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const handle = window.setTimeout(async () => {
      try {
        const res = await apiRequest<SearchResult[]>('/search', { params: { q: term } });
        if (cancelled) return;
        setResults(res.data ?? []);
        setActiveIndex(0);
        setError(null);
      } catch (err: any) {
        if (!cancelled) {
          setResults([]);
          setError(err?.message || 'Search is unavailable right now');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, open]);

  const select = useCallback(
    (result: SearchResult) => {
      onNavigate(result.tab);
      onClose();
    },
    [onNavigate, onClose]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      select(results[activeIndex]);
    }
  };

  if (!open) return null;

  return (
    <div className="modal-overlay items-start pt-[10vh]" onClick={onClose}>
      <div
        className="modal-panel max-w-xl w-full"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Global workspace search"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search employees, projects, tasks, departments…"
            className="flex-1 bg-transparent border-0 outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            aria-label="Search query"
          />
          <button onClick={onClose} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto">
          {loading && <div className="px-4 py-6 text-xs text-[var(--text-muted)]">Searching workspace…</div>}

          {!loading && error && <div className="px-4 py-6 text-xs text-[var(--status-danger)]">{error}</div>}

          {!loading && !error && query.trim().length < 2 && (
            <div className="px-4 py-6 text-xs text-[var(--text-muted)]">
              Type at least two characters to search across the workspace.
            </div>
          )}

          {!loading && !error && query.trim().length >= 2 && results.length === 0 && (
            <div className="px-4 py-6 text-xs text-[var(--text-muted)]">No records match “{query.trim()}”.</div>
          )}

          {!loading &&
            results.map((result, index) => {
              const Icon = typeIcon[result.type] || Search;
              return (
                <button
                  key={`${result.type}-${result.id}`}
                  onClick={() => select(result)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition ${
                    index === activeIndex ? 'bg-[var(--accent-soft)]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-[var(--bg-surface-3)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[var(--text-primary)] truncate">{result.title}</span>
                    <span className="block text-[11px] text-[var(--text-muted)] truncate">{result.subtitle}</span>
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] shrink-0">{result.type}</span>
                </button>
              );
            })}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
          <span>Results respect your current role and organization.</span>
          <span className="flex items-center gap-1">
            <CornerDownLeft className="w-3 h-3" /> to open · Esc to close
          </span>
        </div>
      </div>
    </div>
  );
};
