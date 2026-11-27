import { Compass } from 'lucide-react';
import { ButtonLink } from '../design-system/Button';
import { Page } from '../components/Page';

export default function NotFoundPage() {
  return (
    <Page>
      <div className="flex min-h-[58vh] flex-col items-center justify-center text-center">
        <span className="grid h-12 w-12 place-items-center rounded-full border border-line bg-elevated text-faint">
          <Compass className="h-5 w-5" />
        </span>
        <p className="eyebrow mt-5">404</p>
        <h1 className="mt-2 font-display text-[34px] leading-tight text-ink">This room is not on the floor plan.</h1>
        <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted">
          The page you asked for does not exist, or you no longer have access to it.
        </p>
        <ButtonLink to="/" variant="primary" className="mt-6">
          Back to dashboard
        </ButtonLink>
      </div>
    </Page>
  );
}
