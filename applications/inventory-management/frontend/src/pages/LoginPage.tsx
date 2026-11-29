import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LogIn, ShieldCheck } from 'lucide-react';
import AuroraBackground from '../components/background/AuroraBackground';
import { useAuth } from '../providers/AuthProvider';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !password) return;
    setSubmitting(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-screen">
      <AuroraBackground />
      <div className="auth-shell">
        <div className="auth-brand">
          <div className="rail-mark" aria-hidden="true">
            E
          </div>
          <div>
            <div className="brand-name">ESSENZIAT</div>
            <div className="brand-tag">RETAIL &amp; INVENTORY OS</div>
          </div>
        </div>

        <section className="auth-card glass-panel" aria-labelledby="login-title">
          <p className="auth-kicker">Secure workspace</p>
          <h1 id="login-title" className="auth-title">
            Sign in
          </h1>
          <p className="auth-sub">Use the credentials issued by your workspace administrator.</p>

          <form className="auth-form" onSubmit={handleSubmit}>
            {error ? (
              <div className="auth-error" role="alert">
                {error}
              </div>
            ) : null}

            <label className="field" htmlFor="login-username">
              <span className="label">Username or email</span>
              <input
                id="login-username"
                className="input"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={submitting}
                required
              />
            </label>

            <label className="field" htmlFor="login-password">
              <span className="label">Password</span>
              <span className="auth-password">
                <input
                  id="login-password"
                  className="input"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-password__toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  disabled={submitting}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </label>

            <button className="btn primary auth-submit" type="submit" disabled={submitting || !username.trim() || !password}>
              <LogIn size={15} />
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="auth-foot">
            <ShieldCheck size={13} aria-hidden="true" />
            Sessions are verified by the API and stored server-side.
          </p>
        </section>

        <p className="auth-note">Contact your workspace administrator if you need access.</p>
      </div>
    </div>
  );
}
