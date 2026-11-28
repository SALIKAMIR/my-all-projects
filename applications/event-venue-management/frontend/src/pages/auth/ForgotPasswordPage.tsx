import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../../design-system/Button';
import { Field, Input } from '../../design-system/Field';
import { InlineNotice } from '../../design-system/States';
import { api, ApiError } from '../../services/api';
import { AuthCard } from './AuthCard';

const schema = z.object({ email: z.string().trim().email('Enter a valid email address') });
type Values = z.infer<typeof schema>;

type ForgotResponse = {
  ok: boolean;
  message: string;
  emailDeliveryConfigured: boolean;
  developmentResetUrl: string | null;
  resetExpiresInMinutes: number;
};

export default function ForgotPasswordPage() {
  const [result, setResult] = useState<ForgotResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      setResult(await api.post<ForgotResponse>('/auth/forgot-password', values));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create a reset request.');
    }
  });

  return (
    <AuthCard
      eyebrow="Account recovery"
      title="Reset your password"
      description="Enter the email linked to your ESSENZIAT account."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
          <ArrowLeft className="h-3 w-3" /> Back to sign in
        </Link>
      }
    >
      {result ? (
        <div className="space-y-4">
          <InlineNotice tone="positive">{result.message}</InlineNotice>
          {result.developmentResetUrl ? (
            <div className="rounded-[12px] border border-line bg-[#fbfaf8] p-4">
              <p className="text-[11px] uppercase tracking-[0.1em] text-faint">Development delivery</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                Email delivery is <strong className="font-medium text-ink">not configured</strong> in this environment, so no
                email was sent. Use this one-time link (valid for {result.resetExpiresInMinutes} minutes):
              </p>
              <Link to={result.developmentResetUrl.replace(window.location.origin, '')} className="mt-2 block break-all text-[12px] font-medium text-ink underline underline-offset-4">
                {result.developmentResetUrl}
              </Link>
            </div>
          ) : result.emailDeliveryConfigured ? (
            <InlineNotice>
              Check your inbox for the reset link. It expires in {result.resetExpiresInMinutes} minutes and can be used
              once. If it does not arrive, check your spam folder or request another link.
            </InlineNotice>
          ) : (
            <InlineNotice>
              Email delivery is not configured in this environment. An administrator must configure an email provider
              before reset emails can be delivered.
            </InlineNotice>
          )}
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <InlineNotice tone="critical">{error}</InlineNotice> : null}
          <Field label="Email address" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" {...register('email')} aria-invalid={!!errors.email} />
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting}>
            Request reset link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
