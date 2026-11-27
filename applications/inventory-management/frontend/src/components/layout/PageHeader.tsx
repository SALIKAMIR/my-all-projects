import type { ReactNode } from 'react';

/** Consistent module heading: title, contextual description and actions. */
export default function PageHeader({
  title,
  description,
  kicker,
  actions,
}: {
  title: string;
  description?: string;
  kicker?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div className="page-header__copy">
        {kicker ? <span className="page-kicker">{kicker}</span> : null}
        <h2>{title}</h2>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </div>
  );
}
