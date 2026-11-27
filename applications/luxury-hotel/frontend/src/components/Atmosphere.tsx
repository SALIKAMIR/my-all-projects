import { motion, useScroll, useSpring } from 'motion/react'

import { cx } from '../lib/cx'

/** A single hairline that fills as the page is read. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, restDelta: 0.001 })
  return (
    <motion.div
      aria-hidden
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-[60] h-[2px] origin-left bg-[linear-gradient(90deg,#3d5b70,#8fa6b5_55%,#d9b678)]"
    />
  )
}

/** Slow coloured light drifting behind a section. Purely decorative. */
export function Aurora({ className, tone = 'cool' }: { className?: string; tone?: 'cool' | 'warm' | 'mixed' }) {
  return (
    <div aria-hidden className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div
        className={cx(
          'absolute -top-[30%] -left-[10%] size-[62vw] rounded-full blur-[70px] animate-aurora',
          tone === 'warm' ? 'bg-[radial-gradient(circle,rgb(217_182_120/0.35),transparent_66%)]' : 'bg-[radial-gradient(circle,rgb(143_166_181/0.4),transparent_66%)]',
        )}
      />
      <div
        className={cx(
          'absolute -right-[18%] -bottom-[35%] size-[54vw] rounded-full blur-[80px] animate-aurora [animation-delay:-9s]',
          tone === 'cool' ? 'bg-[radial-gradient(circle,rgb(210_226_236/0.5),transparent_66%)]' : 'bg-[radial-gradient(circle,rgb(215_186_150/0.36),transparent_66%)]',
        )}
      />
      {tone === 'mixed' && (
        <div className="absolute top-[20%] left-[40%] size-[38vw] rounded-full bg-[radial-gradient(circle,rgb(120_175_200/0.28),transparent_66%)] blur-[60px] animate-float-slow" />
      )}
    </div>
  )
}

/** An endless, quiet band of words. Pauses on hover. */
export function Marquee({ items, className }: { items: string[]; className?: string }) {
  const row = [...items, ...items]
  return (
    <div className={cx('group overflow-hidden border-y border-line bg-surface/70', className)} aria-hidden>
      <div className="marquee gap-10 py-4 md:py-5">
        {row.map((item, i) => (
          <span key={`${item}-${i}`} className="caps flex shrink-0 items-center gap-10 text-muted/80">
            {item}
            <span className="size-1 rounded-full bg-glacier/70" />
          </span>
        ))}
      </div>
    </div>
  )
}

/** Fine film grain over photography, so large flat images feel printed. */
export function Grain({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cx('pointer-events-none absolute inset-0 opacity-[0.06] mix-blend-overlay', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
      }}
    />
  )
}
