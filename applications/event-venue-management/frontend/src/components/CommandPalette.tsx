import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, CornerDownLeft, Plus, Search } from 'lucide-react';
import { NAV_GROUPS } from '../design-system/tokens';
import { cn } from '../utils/cn';

type Command = { id: string; label: string; hint: string; to: string; kind: 'navigate' | 'create' };

const creationCommands: Command[] = [
  { id: 'new-event', label: 'Create event', hint: 'Events', to: '/events?new=1', kind: 'create' },
  { id: 'new-venue', label: 'Add venue', hint: 'Venues', to: '/venues?new=1', kind: 'create' },
  { id: 'new-booking', label: 'New booking', hint: 'Bookings', to: '/bookings?new=1', kind: 'create' },
  { id: 'new-client', label: 'Add client', hint: 'Clients', to: '/clients?new=1', kind: 'create' },
  { id: 'new-task', label: 'Create task', hint: 'Tasks', to: '/tasks?new=1', kind: 'create' },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const commands = useMemo<Command[]>(() => {
    const pages = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        id: `nav-${item.to}`,
        label: item.label,
        hint: group.label,
        to: item.to,
        kind: 'navigate' as const,
      })),
    );
    const all = [...creationCommands, ...pages];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 9);
    return all.filter((command) => `${command.label} ${command.hint}`.toLowerCase().includes(q)).slice(0, 10);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  useEffect(() => setActiveIndex(0), [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((index) => (commands.length === 0 ? 0 : (index + 1) % commands.length));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((index) => (commands.length === 0 ? 0 : (index - 1 + commands.length) % commands.length));
      }
      if (event.key === 'Enter' && commands[activeIndex]) {
        event.preventDefault();
        navigate(commands[activeIndex].to);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, commands, activeIndex, navigate, onClose]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[12vh]">
          <motion.div
            className="absolute inset-0 bg-[#171614]/30 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.995 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-[540px] overflow-hidden rounded-[16px] border border-line bg-elevated shadow-pop"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace search"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Search className="h-4 w-4 text-faint" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search pages and create…"
                className="h-12 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-faint"
                aria-label="Search pages and actions"
              />
              <kbd className="rounded border border-line bg-[#faf8f5] px-1.5 py-0.5 text-[10px] text-faint">ESC</kbd>
            </div>
            <div className="max-h-[340px] overflow-y-auto p-1.5">
              {commands.length === 0 ? (
                <p className="px-3 py-8 text-center text-[12.5px] text-faint">No matches for “{query}”.</p>
              ) : (
                commands.map((command, index) => (
                  <button
                    key={command.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      navigate(command.to);
                      onClose();
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                      index === activeIndex ? 'bg-[#f4f1ec]' : 'hover:bg-[#faf8f5]',
                    )}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-line bg-elevated text-faint">
                      {command.kind === 'create' ? <Plus className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                    </span>
                    <span className="flex-1 text-[12.5px] text-ink">{command.label}</span>
                    <span className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{command.hint}</span>
                    {index === activeIndex ? <CornerDownLeft className="h-3 w-3 text-faint" /> : null}
                  </button>
                ))
              )}
            </div>
            <div className="border-t border-line bg-[#fbfaf8] px-4 py-2 text-[10.5px] text-faint">
              Navigate with ↑ ↓ · open with ↵ · command palette ⌘K
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
