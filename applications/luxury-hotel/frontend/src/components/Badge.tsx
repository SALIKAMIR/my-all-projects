import type { ReactNode } from 'react'

import { cx } from '../lib/cx'

export type BadgeTone = 'neutral' | 'glacier' | 'success' | 'danger' | 'glass'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-frost text-ink',
  glacier: 'bg-glacier-soft text-glacier-deep',
  success: 'bg-success/10 text-success',
  danger: 'bg-danger/10 text-danger',
  glass: 'glass text-white',
}

export function Badge({ tone = 'neutral', className, children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  return <span className={cx('caps inline-flex h-7 items-center gap-1.5 rounded-[var(--radius-xs)] px-2.5 !text-[11px]', tones[tone], className)}>{children}</span>
}
