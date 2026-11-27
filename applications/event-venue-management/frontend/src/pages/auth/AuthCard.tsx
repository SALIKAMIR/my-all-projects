import type { ReactNode } from 'react';

export function AuthCard({ eyebrow, title, description, children, footer }: { eyebrow?: string; title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div>
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <h1 className="font-display text-[34px] leading-[1.06] text-ink">{title}</h1>
      {description ? <p className="mt-2 text-[13px] leading-relaxed text-muted">{description}</p> : null}
      <div className="mt-7">{children}</div>
      {footer ? <div className="mt-6 text-[12.5px] text-muted">{footer}</div> : null}
    </div>
  );
}
