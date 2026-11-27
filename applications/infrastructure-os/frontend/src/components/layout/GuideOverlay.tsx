import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, RotateCcw, SkipForward, X } from 'lucide-react';
import { GUIDE_STEPS, nextSectionStart, type GuideMode } from '@/lib/guide';

const STORAGE_KEY = 'ess.guide';

interface GuideState {
  index: number;
  mode: GuideMode;
  completed: boolean;
}

function readState(): GuideState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { index: 0, mode: 'beginner', completed: false };
    const parsed = JSON.parse(raw) as Partial<GuideState>;
    return {
      index: typeof parsed.index === 'number' ? parsed.index : 0,
      mode: parsed.mode === 'professional' ? 'professional' : 'beginner',
      completed: parsed.completed === true,
    };
  } catch {
    return { index: 0, mode: 'beginner', completed: false };
  }
}

function writeState(state: GuideState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // A blocked localStorage must not break the guide.
  }
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const CARD_WIDTH = 384;

/**
 * Walkthrough overlay: navigates to the step's route, cuts a hole around the
 * real element and explains it. It never blocks the interface — the veil ignores
 * pointer events so the user can still click around, and the card is dismissible
 * at any time.
 */
export function GuideOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState<GuideState>(() => readState());
  const [rect, setRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const step = GUIDE_STEPS[Math.min(state.index, GUIDE_STEPS.length - 1)];
  const total = GUIDE_STEPS.length;
  const isLast = state.index >= total - 1;

  const update = useCallback((patch: Partial<GuideState>) => {
    setState((current) => {
      const next = { ...current, ...patch };
      writeState(next);
      return next;
    });
  }, []);

  // Resume where the user stopped; a finished guide starts over on reopening.
  useEffect(() => {
    if (!open) return;
    setState((current) => {
      const next = current.completed ? { ...current, index: 0, completed: false } : current;
      writeState(next);
      return next;
    });
  }, [open]);

  // Open the step's route when the step changes — but never drag the user back
  // if they deliberately navigate somewhere else mid-tour.
  const pathnameRef = useRef(location.pathname);
  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);
  useEffect(() => {
    if (!open || !step) return;
    if (pathnameRef.current !== step.route) navigate(step.route);
  }, [open, step, navigate]);

  // Measure the highlight target; re-measure on resize, scroll and route settle.
  useEffect(() => {
    if (!open || !step) return;
    let frame = 0;
    const measure = () => {
      if (!step.target) {
        setRect(null);
        return;
      }
      const element = document.querySelector<HTMLElement>(`[data-guide="${step.target}"]`);
      if (!element) {
        setRect(null);
        return;
      }
      const box = element.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) {
        setRect(null);
        return;
      }
      setRect({ top: box.top, left: box.left, width: box.width, height: box.height });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    schedule();
    const timer = window.setTimeout(schedule, 260);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [open, step, location.pathname]);

  // Keyboard navigation.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setState((current) => {
          const next = { ...current, index: Math.min(current.index + 1, total - 1) };
          writeState(next);
          return next;
        });
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setState((current) => {
          const next = { ...current, index: Math.max(current.index - 1, 0) };
          writeState(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, total]);

  const cardPosition = useMemo(() => {
    const margin = 14;
    const viewportWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
    const viewportHeight = typeof window === 'undefined' ? 900 : window.innerHeight;
    if (!rect) {
      return { top: Math.max(margin, viewportHeight / 2 - 170), left: Math.max(margin, viewportWidth / 2 - CARD_WIDTH / 2) };
    }
    const prefer = step?.placement ?? 'right';
    let left = rect.left + rect.width + margin;
    let top = rect.top;
    if (prefer === 'right' && left + CARD_WIDTH > viewportWidth - margin) {
      left = rect.left - CARD_WIDTH - margin;
    }
    if (prefer === 'left') {
      left = rect.left - CARD_WIDTH - margin;
    }
    if (prefer === 'bottom') {
      top = rect.top + rect.height + margin;
      left = Math.min(Math.max(margin, rect.left), viewportWidth - CARD_WIDTH - margin);
    }
    if (prefer === 'top') {
      top = rect.top - 320;
      left = Math.min(Math.max(margin, rect.left), viewportWidth - CARD_WIDTH - margin);
    }
    left = Math.min(Math.max(margin, left), Math.max(margin, viewportWidth - CARD_WIDTH - margin));
    top = Math.min(Math.max(margin, top), Math.max(margin, viewportHeight - 320));
    return { top, left };
  }, [rect, step]);

  if (!open || !step) return null;

  const body = state.mode === 'professional' ? step.professional : step.beginner;
  const progress = ((state.index + 1) / total) * 100;

  const go = (index: number) => update({ index: Math.max(0, Math.min(index, total - 1)) });
  const finish = () => {
    update({ completed: true });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] no-print" aria-live="polite">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {rect ? (
          <div
            className="absolute rounded-[10px] transition-all duration-200 ease-out"
            style={{
              top: rect.top - 4,
              left: rect.left - 4,
              width: rect.width + 8,
              height: rect.height + 8,
              boxShadow: '0 0 0 9999px rgba(3, 8, 13, 0.74), 0 0 0 1px var(--accent), 0 0 24px 2px color-mix(in srgb, var(--accent) 45%, transparent)',
            }}
          />
        ) : (
          <div className="absolute inset-0 bg-[#03080d]/70" />
        )}
      </div>

      <div
        ref={cardRef}
        role="dialog"
        aria-label={`Guide: ${step.title}`}
        aria-modal="false"
        className="animate-scale-in absolute w-[384px] overflow-hidden rounded-xl border border-hairline-strong/80 bg-[#0e1a25]/98 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.95)] backdrop-blur-xl"
        style={{ top: cardPosition.top, left: cardPosition.left }}
      >
        <div className="relative">
          <span className="pointer-events-none absolute inset-x-0 top-0 h-px accent-gradient opacity-80" aria-hidden />
          <div className="flex items-center gap-2 px-3.5 pb-1 pt-3">
            <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] accent-text">
              {step.section}
            </span>
            <span className="text-[10px] text-ink-faint">
              Step {state.index + 1} of {total}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="ml-auto rounded-md p-1 text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink"
              aria-label="Close guide"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mx-3.5 mt-1 h-[3px] overflow-hidden rounded-full bg-surface-hover">
            <div className="h-full accent-gradient transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="px-3.5 pb-3 pt-3">
          <h2 className="font-display text-[15px] font-semibold text-ink">{step.title}</h2>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">{body}</p>

          <div className="mt-3 flex items-center gap-1 rounded-lg border border-hairline/70 bg-surface/40 p-0.5">
            {(['beginner', 'professional'] as GuideMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => update({ mode })}
                aria-pressed={state.mode === mode}
                className={`flex-1 rounded-md px-2 py-1 text-[10.5px] font-medium capitalize transition-colors ${
                  state.mode === mode ? 'bg-surface-hover text-ink' : 'text-ink-faint hover:text-ink-soft'
                }`}
              >
                {mode} mode
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 border-t border-hairline/70 bg-surface/30 px-3 py-2.5">
          <button
            type="button"
            onClick={() => go(state.index - 1)}
            disabled={state.index === 0}
            className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <button
            type="button"
            onClick={() => go(nextSectionStart(state.index))}
            disabled={isLast}
            title="Jump past the rest of this section"
            className="flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SkipForward className="h-3.5 w-3.5" /> Skip section
          </button>
          <button
            type="button"
            onClick={finish}
            className="ml-auto rounded-md px-2 py-1.5 text-[11px] text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft"
          >
            Skip guide
          </button>
          {isLast ? (
            <button
              type="button"
              onClick={finish}
              className="flex items-center gap-1 rounded-md accent-gradient px-2.5 py-1.5 text-[11px] font-semibold text-[#06101a]"
            >
              Finish <Check className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => go(state.index + 1)}
              className="flex items-center gap-1 rounded-md accent-gradient px-2.5 py-1.5 text-[11px] font-semibold text-[#06101a]"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => go(0)}
          className="flex w-full items-center justify-center gap-1 border-t border-hairline/60 py-1.5 text-[10px] text-ink-faint transition-colors hover:bg-surface-hover hover:text-ink-soft"
        >
          <RotateCcw className="h-3 w-3" /> Restart guide
        </button>
      </div>
    </div>
  );
}
