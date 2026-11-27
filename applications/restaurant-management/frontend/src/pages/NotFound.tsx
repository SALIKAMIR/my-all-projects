import { Link } from '../router/Link';

export function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="text-6xl font-bold text-[var(--color-esenziat-text-muted)]">404</div>
      <h1 className="mt-3 text-xl font-semibold text-[var(--color-esenziat-text)]">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--color-esenziat-text-muted)]">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-4 inline-flex items-center rounded-lg bg-[var(--color-essenziat-accent)] px-4 py-2 text-sm font-medium text-[#0b0d0f] hover:opacity-90">
        Go to Dashboard
      </Link>
    </div>
  );
}
