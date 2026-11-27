import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../design-system/Button';
import { Field, Input } from '../../design-system/Field';
import { InlineNotice } from '../../design-system/States';
import { api, ApiError } from '../../services/api';
import { AuthCard } from './AuthCard';

const schema = z
  .object({
    password: z
      .string()
      .min(10, 'Use at least 10 characters')
      .regex(/[a-zA-Z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
type Values = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: '', confirmPassword: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password: values.password });
      setDone(true);
      window.setTimeout(() => navigate('/login', { replace: true }), 1600);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reset your password.');
    }
  });

  return (
    <AuthCard eyebrow="Account recovery" title="Choose a new password" description="Resetting your password signs you out of all other sessions.">
      {!token ? (
        <InlineNotice tone="critical">
          This link is missing a reset token. Request a new link from the{' '}
          <Link to="/forgot-password" className="font-medium underline underline-offset-4">forgot password page</Link>.
        </InlineNotice>
      ) : done ? (
        <InlineNotice tone="positive">Password updated. Redirecting you to sign in…</InlineNotice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <InlineNotice tone="critical">{error}</InlineNotice> : null}
          <Field label="New password" htmlFor="password" error={errors.password?.message} required hint="10+ chars, letters and numbers">
            <Input id="password" type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!errors.password} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
            <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} aria-invalid={!!errors.confirmPassword} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting}>
            Update password
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
