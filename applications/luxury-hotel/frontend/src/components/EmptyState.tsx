import type { ReactNode } from 'react'

import { cx } from '../lib/cx'

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center border border-dashed border-line-strong px-6 py-16 text-center', className)}>
      {icon && <div className="mb-5 inline-flex size-14 items-center justify-center rounded-full bg-frost text-glacier-deep">{icon}</div>}
      <h3 className="font-display text-[28px]">{title}</h3>
      {children && <div className="mt-2 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-7">{action}</div>}
    </div>
  )
}
