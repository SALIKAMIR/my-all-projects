import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Button } from '../../design-system/Button';
import { Field, Input } from '../../design-system/Field';
import { InlineNotice } from '../../design-system/States';
import { useAuth } from '../../providers/AuthProvider';
import { ApiError } from '../../services/api';
import { AuthCard } from './AuthCard';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});
type Values = z.infer<typeof schema>;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await login(values);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
    }
  });

  return (
    <AuthCard
      eyebrow="Workspace access"
      title="Sign in to ESSENZIAT"
      description="Continue managing your events, venues, bookings and financials."
      footer={
        <div className="flex flex-col gap-2">
          <span>
            New to ESSENZIAT?{' '}
            <Link to="/register" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Create an organization
            </Link>
          </span>
          {import.meta.env.DEV ? (
            <button
              type="button"
              onClick={() => {
                setValue('email', 'demo@essenziat.dev');
                setValue('password', 'DemoPass1234');
              }}
              className="w-fit text-[11.5px] text-faint underline decoration-line underline-offset-4 hover:text-muted"
            >
              Use the seeded demo account
            </button>
          ) : null}
        </div>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? <InlineNotice tone="critical">{error}</InlineNotice> : null}
        <Field label="Email address" htmlFor="email" error={errors.email?.message} required>
          <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" {...register('email')} aria-invalid={!!errors.email} />
        </Field>
        <Field
          label="Password"
          htmlFor="password"
          error={errors.password?.message}
          required
          hint={<Link to="/forgot-password" className="hover:text-ink">Forgot password?</Link>}
        >
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Your password"
              className="pr-10"
              {...register('password')}
              aria-invalid={!!errors.password}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting} iconRight={<ArrowRight className="h-3.5 w-3.5" />}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
