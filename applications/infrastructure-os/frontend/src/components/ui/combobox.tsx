import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

/**
 * Searchable select with full keyboard support.
 *
 * Used for master data such as country and state. When `allowCustom` is set the
 * typed value can be accepted verbatim so a country or city outside the bundled
 * list never blocks project creation.
 */
export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Search…',
  ariaLabel,
  allowCustom = false,
  disabled = false,
  className = '',
}: {
  value: string;
  onChange: (value: string) => void;
  options: readonly ComboboxOption[];
  placeholder?: string;
  ariaLabel: string;
  allowCustom?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setQuery(value), [value]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options.slice(0, 120);
    return options
      .filter((option) => option.label.toLowerCase().includes(term) || option.value.toLowerCase().includes(term) || option.hint?.toLowerCase().includes(term))
      .slice(0, 120);
  }, [options, query]);

  const customAllowed = allowCustom && query.trim().length > 0 && !filtered.some((option) => option.label.toLowerCase() === query.trim().toLowerCase());

  const choose = (next: string) => {
    onChange(next);
    setQuery(next);
    setOpen(false);
  };

  const commitTyped = () => {
    const term = query.trim();
    if (!term) return;
    const exact = options.find((option) => option.label.toLowerCase() === term.toLowerCase());
    if (exact) choose(exact.value);
    else if (allowCustom) choose(term);
    else setQuery(value);
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" aria-hidden />
      <input
        ref={inputRef}
        value={query}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-autocomplete="list"
        role="combobox"
        autoComplete="off"
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          setQuery(value);
          setHighlight(0);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setHighlight(0);
        }}
        onBlur={() => {
          // Let a click on an option land before restoring the typed value.
          window.setTimeout(() => {
            if (!wrapRef.current?.contains(document.activeElement)) {
              setOpen(false);
              setQuery(value);
            }
          }, 120);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setHighlight((index) => Math.min(filtered.length - 1 + (customAllowed ? 1 : 0), index + 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlight((index) => Math.max(0, index - 1));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            if (!open) {
              setOpen(true);
              return;
            }
            if (filtered[highlight]) choose(filtered[highlight].value);
            else if (customAllowed) choose(query.trim());
            else commitTyped();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            setOpen(false);
            setQuery(value);
            inputRef.current?.blur();
          } else if (event.key === 'Tab') {
            if (open) {
              setOpen(false);
              commitTyped();
            }
          }
        }}
        className="h-9 w-full rounded-[9px] border border-hairline-strong/80 bg-surface/70 pl-8 pr-8 text-[13px] text-ink placeholder:text-ink-faint transition-colors hover:border-hairline-strong focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15 disabled:opacity-60"
      />
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" aria-hidden />
      {open ? (
        <div
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto scroll-thin rounded-[9px] border border-hairline-strong/80 bg-surface-panel p-1 shadow-xl shadow-black/40"
        >
          {filtered.map((option, index) => (
            <button
              key={`${option.value}-${option.hint ?? ''}`}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option.value)}
              onMouseEnter={() => setHighlight(index)}
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] ${
                index === highlight ? 'bg-surface-hover text-ink' : 'text-ink-muted'
              }`}
            >
              <span className="truncate">{option.label}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                {option.hint ? <span className="text-[10px] text-ink-faint">{option.hint}</span> : null}
                {option.value === value ? <Check className="h-3 w-3 accent-text" /> : null}
              </span>
            </button>
          ))}
          {customAllowed ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(query.trim())}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] ${
                highlight === filtered.length ? 'bg-surface-hover text-ink' : 'text-ink-muted'
              }`}
            >
              Use “{query.trim()}”
            </button>
          ) : null}
          {!filtered.length && !customAllowed ? (
            <p className="px-2 py-2 text-[11px] text-ink-faint">No matching option</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
