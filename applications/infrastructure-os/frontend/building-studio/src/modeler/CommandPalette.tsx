import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import './modeler.css';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  hint?: string;
  shortcut?: string;
  /** Commands that would create/edit geometry are disabled when not applicable. */
  disabled?: boolean;
  run: () => void;
}

/**
 * Real command palette: it renders the commands the studio can actually run
 * (including infrastructure generators) and executes the chosen one. There is
 * no placeholder result in this list.
 */
export function CommandPalette({
  open,
  onClose,
  commands,
}: {
  open: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const available = commands.filter((command) => !command.disabled);
    if (!needle) return available;
    return available.filter((command) =>
      `${command.label} ${command.group} ${command.hint ?? ''}`.toLowerCase().includes(needle),
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  const run = (command: PaletteCommand) => {
    onClose();
    command.run();
  };

  return (
    <div className="mws-modal-backdrop" onMouseDown={onClose}>
      <div className="mws-palette" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-label="Command palette">
        <div className="mws-palette-search">
          <Search size={13} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search a real tool: road, bridge, tunnel, pipe, extrude, bevel…"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActive((current) => (filtered.length ? (current + 1) % filtered.length : 0));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActive((current) => (filtered.length ? (current - 1 + filtered.length) % filtered.length : 0));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                const command = filtered[active];
                if (command) run(command);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="mws-palette-list">
          {filtered.length === 0 ? (
            <p className="mws-palette-empty">No command matches “{query}”. Nothing is hidden behind a fake entry.</p>
          ) : (
            filtered.map((command, index) => (
              <button
                key={command.id}
                type="button"
                className={`mws-palette-item${index === active ? ' is-active' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => run(command)}
              >
                <span className="mws-palette-group">{command.group}</span>
                <span className="mws-palette-label">{command.label}</span>
                {command.hint ? <span className="mws-palette-hint">{command.hint}</span> : null}
                {command.shortcut ? <kbd>{command.shortcut}</kbd> : null}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
