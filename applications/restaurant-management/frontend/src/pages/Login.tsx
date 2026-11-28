import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../auth/api';
import { webConfig } from '../env';
import { Button, Card, Input } from '../components/ui';

export function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 429 ? 'Too many attempts. Please wait a minute and try again.' : err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-esenziat-bg,#0b0d0f)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="flex items-center justify-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--color-essenziat-accent)] text-sm font-bold text-[#0b0d0f]">
              E
            </div>
            <div className="text-left">
              <div className="text-sm font-semibold tracking-tight text-[var(--color-esenziat-text)]">
                {webConfig.brandName}
              </div>
              <div className="text-[10px] uppercase tracking-widest text-[var(--color-esenziat-text-muted)]">
                {webConfig.brandCompany}
              </div>
            </div>
          </div>
        </div>

        <Card variant="elevated">
          <h1 className="text-lg font-semibold text-[var(--color-esenziat-text)]">Sign in</h1>
          <p className="mt-1 text-sm text-[var(--color-esenziat-text-muted)]">
            Use your restaurant staff credentials to continue.
          </p>

          <form className="mt-5 flex flex-col gap-4" onSubmit={onSubmit}>
            <Input
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@restaurant.com"
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••••••"
            />

            {error && (
              <div
                role="alert"
                className="rounded-md border border-[var(--color-esenziat-error)] bg-[rgba(244,93,93,0.1)] px-3 py-2 text-sm text-[var(--color-esenziat-error)]"
              >
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" loading={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-4 text-xs text-[var(--color-esenziat-text-muted)]">
            Access is limited to provisioned staff accounts. Contact your administrator if you cannot sign in.
          </p>
        </Card>
      </div>
    </div>
  );
}
