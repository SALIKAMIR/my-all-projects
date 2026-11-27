import { motion } from 'framer-motion';
import { cn } from '../utils/cn';

export type TabItem = { value: string; label: string; count?: number };

export function Tabs({
  items,
  value,
  onChange,
  className,
  variant = 'underline',
}: {
  items: TabItem[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  variant?: 'underline' | 'pill';
}) {
  if (variant === 'pill') {
    return (
      <div className={cn('inline-flex items-center gap-1 rounded-full border border-line bg-[#f7f5f1] p-1', className)} role="tablist">
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={cn(
                'relative rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors',
                active ? 'text-[#f7f5f1]' : 'text-muted hover:text-ink',
              )}
            >
              {active ? (
                <motion.span
                  layoutId={`pill-tab-${items.map((i) => i.value).join('-')}`}
                  className="absolute inset-0 rounded-full bg-ink"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative z-10">
                {item.label}
                {item.count !== undefined ? <span className="ml-1.5 opacity-60">{item.count}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-1 border-b border-line', className)} role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative -mb-px flex items-center gap-1.5 px-3 py-2.5 text-[12.5px] font-medium transition-colors',
              active ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[10.5px] leading-none text-muted">{item.count}</span>
            ) : null}
            {active ? (
              <motion.span
                layoutId={`tab-underline-${items.map((i) => i.value).join('-')}`}
                className="absolute inset-x-2 -bottom-px h-[1.5px] bg-ink"
                transition={{ type: 'spring', stiffness: 460, damping: 38 }}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
