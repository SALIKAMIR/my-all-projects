import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight } from 'lucide-react';
import { Button } from '../../design-system/Button';
import { Field, Input, Select } from '../../design-system/Field';
import { InlineNotice } from '../../design-system/States';
import { useAuth } from '../../providers/AuthProvider';
import { ApiError } from '../../services/api';
import { AuthCard } from './AuthCard';

const schema = z
  .object({
    organizationName: z.string().trim().min(2, 'Organization name is required').max(80),
    name: z.string().trim().min(2, 'Your name is required').max(80),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(10, 'Use at least 10 characters')
      .regex(/[a-zA-Z]/, 'Include at least one letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
    currency: z.string().length(3),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
type Values = z.infer<typeof schema>;

export default function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { organizationName: '', name: '', email: '', password: '', confirmPassword: '', currency: 'USD' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await registerAccount({
        organizationName: values.organizationName,
        name: values.name,
        email: values.email,
        password: values.password,
        currency: values.currency,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create your organization.');
    }
  });

  return (
    <AuthCard
      eyebrow="Get started"
      title="Create your workspace"
      description="Set up an organization for your event and venue operations. You will be its owner."
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? <InlineNotice tone="critical">{error}</InlineNotice> : null}
        <Field label="Organization name" htmlFor="organizationName" error={errors.organizationName?.message} required>
          <Input id="organizationName" placeholder="e.g. Northwind Events" {...register('organizationName')} aria-invalid={!!errors.organizationName} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your name" htmlFor="name" error={errors.name?.message} required>
            <Input id="name" autoComplete="name" placeholder="Full name" {...register('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Currency" htmlFor="currency" error={errors.currency?.message}>
            <Select id="currency" {...register('currency')}>
              <option value="USD">USD — US Dollar</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GBP">GBP — Pound Sterling</option>
            </Select>
          </Field>
        </div>
        <Field label="Work email" htmlFor="email" error={errors.email?.message} required>
          <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" {...register('email')} aria-invalid={!!errors.email} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="password" error={errors.password?.message} required hint="10+ chars">
            <Input id="password" type="password" autoComplete="new-password" {...register('password')} aria-invalid={!!errors.password} />
          </Field>
          <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
            <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} aria-invalid={!!errors.confirmPassword} />
          </Field>
        </div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={isSubmitting} iconRight={<ArrowRight className="h-3.5 w-3.5" />}>
          Create workspace
        </Button>
        <p className="text-[11px] leading-relaxed text-faint">
          New workspaces start empty. No sample records are inserted, so every figure you see is your own data.
        </p>
      </form>
    </AuthCard>
  );
}
