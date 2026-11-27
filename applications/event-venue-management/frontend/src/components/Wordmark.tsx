import { cn } from '../utils/cn';

export function Wordmark({ compact = false, inverted = false, className }: { compact?: boolean; inverted?: boolean; className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-[16px] leading-none',
          inverted ? 'bg-[#f7f5f1] text-ink' : 'bg-ink text-[#f7f5f1]',
        )}
        aria-hidden
      >
        <span className="font-display translate-y-[1px]">E</span>
      </span>
      {compact ? null : (
        <span className="min-w-0">
          <span
            className={cn(
              'block text-[12.5px] font-semibold tracking-[0.18em]',
              inverted ? 'text-[#f7f5f1]' : 'text-ink',
            )}
          >
            ESSENZIAT
          </span>
          <span className={cn('block text-[9.5px] uppercase tracking-[0.14em]', inverted ? 'text-[#b9b2a5]' : 'text-faint')}>
            Event &amp; Venue OS
          </span>
        </span>
      )}
    </div>
  );
}
