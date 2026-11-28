import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, KeyRound, ShieldCheck, UserRound } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Field, FormGrid, Input, Select, Toggle } from '../design-system/Field';
import { PageHeader } from '../design-system/PageHeader';
import { ErrorState, InlineNotice, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Page } from '../components/Page';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { notificationsApi, organizationApi, type NotificationPreferences } from '../services/misc';
import { profileApi } from '../services/session';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../services/team';
import { titleCase } from '../utils/format';

const CURRENCIES = [
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'NGN', symbol: '₦' },
  { code: 'KES', symbol: 'KSh' },
  { code: 'ZAR', symbol: 'R' },
  { code: 'AED', symbol: 'د.إ' },
  { code: 'CAD', symbol: 'C$' },
  { code: 'AUD', symbol: 'A$' },
];

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  phone: z.string().max(40).optional(),
  jobTitle: z.string().max(120).optional(),
});
type ProfileValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z.string().min(10, 'Use at least 10 characters').max(200),
    confirm: z.string().min(1, 'Confirm the new password'),
  })
  .refine((values) => values.newPassword === values.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type PasswordValues = z.infer<typeof passwordSchema>;

const organizationSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required').max(120),
  legalName: z.string().max(160).optional(),
  email: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  website: z.string().max(200).optional(),
  addressLine: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  country: z.string().max(80).optional(),
  currency: z.string().min(1),
  taxLabel: z.string().max(40),
  taxRate: z.coerce.number().min(0).max(100),
  timezone: z.string().min(1),
  dateFormat: z.string().min(1),
});
type OrganizationValues = z.infer<typeof organizationSchema>;

export default function SettingsPage() {
  const { user, organization, role, can, refresh } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('profile');

  const organizationQuery = useQuery({ queryKey: ['organization'], queryFn: () => organizationApi.get() });
  const preferencesQuery = useQuery({ queryKey: ['organization', 'preferences'], queryFn: () => organizationApi.getPreferences() });

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    values: { name: user?.name ?? '', phone: user?.phone ?? '', jobTitle: user?.jobTitle ?? '' },
  });
  const passwordForm = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const organizationForm = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    values: {
      name: organization?.name ?? '',
      legalName: organization?.legalName ?? '',
      email: organization?.email ?? '',
      phone: organization?.phone ?? '',
      website: organization?.website ?? '',
      addressLine: organization?.addressLine ?? '',
      city: organization?.city ?? '',
      country: organization?.country ?? '',
      currency: organization?.currency ?? 'USD',
      taxLabel: organization?.taxLabel ?? 'VAT',
      taxRate: Number(organization?.taxRate ?? 0),
      timezone: organization?.timezone ?? 'UTC',
      dateFormat: organization?.dateFormat ?? 'MMM d, yyyy',
    },
  });

  const [preferencesDraft, setPreferencesDraft] = useState<NotificationPreferences | null>(null);
  useEffect(() => {
    if (preferencesQuery.data) setPreferencesDraft(preferencesQuery.data.preferences);
  }, [preferencesQuery.data]);

  const saveProfile = useMutation({
    mutationFn: (values: ProfileValues) =>
      profileApi.update({ name: values.name.trim(), phone: values.phone?.trim() || null, jobTitle: values.jobTitle?.trim() || null }),
    onSuccess: async () => {
      toast.success('Profile updated');
      await refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update your profile'),
  });

  const changePassword = useMutation({
    mutationFn: (values: PasswordValues) => profileApi.changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword }),
    onSuccess: () => {
      toast.success('Password changed');
      passwordForm.reset();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not change your password'),
  });

  const saveOrganization = useMutation({
    mutationFn: (values: OrganizationValues) =>
      organizationApi.update({
        ...values,
        name: values.name.trim(),
        legalName: values.legalName?.trim() || null,
        email: values.email?.trim() || null,
        phone: values.phone?.trim() || null,
        website: values.website?.trim() || null,
        addressLine: values.addressLine?.trim() || null,
        city: values.city?.trim() || null,
        country: values.country?.trim() || null,
        currencySymbol: CURRENCIES.find((item) => item.code === values.currency)?.symbol ?? '$',
      }),
    onSuccess: async () => {
      toast.success('Organization settings saved');
      await refresh();
      queryClient.invalidateQueries({ queryKey: ['organization'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save organization settings'),
  });

  const savePreferences = useMutation({
    mutationFn: (body: Partial<NotificationPreferences>) => organizationApi.updatePreferences(body),
    onSuccess: () => {
      toast.success('Notification preferences saved');
      queryClient.invalidateQueries({ queryKey: ['organization', 'preferences'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save preferences'),
  });

  if (!organization || !role) {
    return (
      <Page>
        <ErrorState message="Your organization could not be loaded." />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Your profile, organization identity, notification preferences and security."
      />

      <Tabs
        items={[
          { value: 'profile', label: 'Profile' },
          { value: 'organization', label: 'Organization' },
          { value: 'notifications', label: 'Notifications' },
          { value: 'security', label: 'Security' },
          { value: 'data', label: 'Data & access' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'profile' ? (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader title="Personal details" subtitle="Shown to your team across the workspace" />
            <CardBody>
              <form className="space-y-4" onSubmit={profileForm.handleSubmit((values) => saveProfile.mutate(values))} noValidate>
                {saveProfile.isError ? <InlineNotice tone="critical">{(saveProfile.error as ApiError).message}</InlineNotice> : null}
                <FormGrid>
                  <Field label="Full name" error={profileForm.formState.errors.name?.message} required>
                    <Input {...profileForm.register('name')} />
                  </Field>
                  <Field label="Job title">
                    <Input placeholder="Head of production" {...profileForm.register('jobTitle')} />
                  </Field>
                </FormGrid>
                <FormGrid>
                  <Field label="Email" hint="Contact an administrator to change your sign-in email">
                    <Input value={user?.email ?? ''} disabled />
                  </Field>
                  <Field label="Phone">
                    <Input {...profileForm.register('phone')} />
                  </Field>
                </FormGrid>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={saveProfile.isPending}>
                    Save profile
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Your access" subtitle="Role in the active organization" />
            <CardBody className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-subtle text-[15px] font-medium text-ink">
                  {user?.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <p className="text-[13px] font-medium text-ink">{user?.name}</p>
                  <p className="text-[11.5px] text-faint">{user?.email}</p>
                </div>
              </div>
              <div className="rounded-lg border border-line px-3.5 py-3">
                <Badge tone="ink">
                  <ShieldCheck className="mr-1 h-3 w-3" /> {ROLE_LABELS[role]}
                </Badge>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{ROLE_DESCRIPTIONS[role]}</p>
              </div>
              <div>
                <p className="eyebrow mb-1.5">Organization</p>
                <p className="text-[12.5px] text-ink">{organization.name}</p>
                <p className="text-[11px] text-faint">{organization.currency} · {organization.timezone}</p>
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'organization' ? (
        organizationQuery.isLoading ? (
          <LoadingBlock rows={6} />
        ) : (
          <Card>
            <CardHeader title="Organization identity" subtitle="Appears on invoices, receipts and exports" />
            <CardBody>
              <form className="space-y-4" onSubmit={organizationForm.handleSubmit((values) => saveOrganization.mutate(values))} noValidate>
                <FormGrid>
                  <Field label="Display name" error={organizationForm.formState.errors.name?.message} required>
                    <Input disabled={!can('settings.write')} {...organizationForm.register('name')} />
                  </Field>
                  <Field label="Legal name">
                    <Input disabled={!can('settings.write')} {...organizationForm.register('legalName')} />
                  </Field>
                </FormGrid>
                <FormGrid>
                  <Field label="Billing email">
                    <Input type="email" disabled={!can('settings.write')} {...organizationForm.register('email')} />
                  </Field>
                  <Field label="Phone">
                    <Input disabled={!can('settings.write')} {...organizationForm.register('phone')} />
                  </Field>
                </FormGrid>
                <Field label="Website">
                  <Input disabled={!can('settings.write')} {...organizationForm.register('website')} />
                </Field>
                <Field label="Address">
                  <Input disabled={!can('settings.write')} {...organizationForm.register('addressLine')} />
                </Field>
                <FormGrid columns={3}>
                  <Field label="City">
                    <Input disabled={!can('settings.write')} {...organizationForm.register('city')} />
                  </Field>
                  <Field label="Country">
                    <Input disabled={!can('settings.write')} {...organizationForm.register('country')} />
                  </Field>
                  <Field label="Timezone">
                    <Input disabled={!can('settings.write')} placeholder="Africa/Lagos" {...organizationForm.register('timezone')} />
                  </Field>
                </FormGrid>
                <FormGrid columns={3}>
                  <Field label="Currency">
                    <Select disabled={!can('settings.write')} {...organizationForm.register('currency')}>
                      {CURRENCIES.map((currency) => (
                        <option key={currency.code} value={currency.code}>
                          {currency.code} ({currency.symbol})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Tax label">
                    <Input disabled={!can('settings.write')} {...organizationForm.register('taxLabel')} />
                  </Field>
                  <Field label="Default tax rate %">
                    <Input type="number" min={0} max={100} step="0.01" disabled={!can('settings.write')} {...organizationForm.register('taxRate')} />
                  </Field>
                </FormGrid>
                <Field label="Date format" hint="Display format used across the interface">
                  <Select disabled={!can('settings.write')} {...organizationForm.register('dateFormat')}>
                    <option value="MMM d, yyyy">Mar 4, 2026</option>
                    <option value="d MMM yyyy">4 Mar 2026</option>
                    <option value="yyyy-MM-dd">2026-03-04</option>
                    <option value="dd/MM/yyyy">04/03/2026</option>
                    <option value="MM/dd/yyyy">03/04/2026</option>
                  </Select>
                </Field>
                {can('settings.write') ? (
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={saveOrganization.isPending}>
                      Save organization
                    </Button>
                  </div>
                ) : (
                  <InlineNotice tone="info">Your role has read-only access to organization settings.</InlineNotice>
                )}
              </form>
            </CardBody>
          </Card>
        )
      ) : null}

      {tab === 'notifications' ? (
        <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
          <Card>
            <CardHeader title="Notification preferences" subtitle="Choose what raises an alert in your workspace" />
            <CardBody className="space-y-1">
              {preferencesQuery.isLoading || !preferencesDraft ? (
                <LoadingBlock rows={4} />
              ) : (
                <>
                  {[
                    { key: 'inAppEnabled' as const, label: 'In-app notifications', description: 'Bell alerts inside ESSENZIAT.' },
                    { key: 'bookingEmails' as const, label: 'Booking emails', description: 'New inquiries, approvals and cancellations.' },
                    { key: 'taskEmails' as const, label: 'Task emails', description: 'Assignments, due dates and mentions.' },
                    { key: 'paymentEmails' as const, label: 'Payment emails', description: 'Receipts, overdue invoices and refunds.' },
                    { key: 'digestEmails' as const, label: 'Weekly digest', description: 'A Monday summary of the week ahead.' },
                  ].map((item) => (
                    <div key={item.key} className="border-b border-line last:border-0">
                      <Toggle
                        label={item.label}
                        description={item.description}
                        checked={preferencesDraft[item.key]}
                        disabled={!can('settings.write') || savePreferences.isPending}
                        onChange={(checked) => {
                          const next = { ...preferencesDraft, [item.key]: checked };
                          setPreferencesDraft(next);
                          savePreferences.mutate({ [item.key]: checked });
                        }}
                      />
                    </div>
                  ))}
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Email delivery" subtitle="Current deployment capability" />
            <CardBody className="space-y-3">
              <InlineNotice tone="info">
                Password reset and team invitation emails are delivered when this deployment has a transactional email provider configured.
              </InlineNotice>
              <p className="text-[11.5px] leading-relaxed text-muted">
                In-app notifications remain fully functional. New accounts fall back to a one-time temporary password when email cannot be delivered; existing accounts use their current password. Booking, task, payment and weekly digest emails are not sent yet.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  notificationsApi.list({ unread: true, pageSize: 20 }).then(
                    () => toast.success('Notifications are available in this workspace'),
                    () => toast.error('Could not reach the notification service'),
                  );
                }}
              >
                Test in-app notifications
              </Button>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'security' ? (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader title="Change password" subtitle="Use at least 10 characters" />
            <CardBody>
              <form className="space-y-4" onSubmit={passwordForm.handleSubmit((values) => changePassword.mutate(values))} noValidate>
                {changePassword.isError ? <InlineNotice tone="critical">{(changePassword.error as ApiError).message}</InlineNotice> : null}
                <Field label="Current password" error={passwordForm.formState.errors.currentPassword?.message} required>
                  <Input type="password" autoComplete="current-password" {...passwordForm.register('currentPassword')} />
                </Field>
                <FormGrid>
                  <Field label="New password" error={passwordForm.formState.errors.newPassword?.message} required>
                    <Input type="password" autoComplete="new-password" {...passwordForm.register('newPassword')} />
                  </Field>
                  <Field label="Confirm new password" error={passwordForm.formState.errors.confirm?.message} required>
                    <Input type="password" autoComplete="new-password" {...passwordForm.register('confirm')} />
                  </Field>
                </FormGrid>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={changePassword.isPending} icon={<KeyRound className="h-3.5 w-3.5" />}>
                    Update password
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Session security" subtitle="How this workspace protects access" />
            <CardBody className="space-y-3 text-[12px] leading-relaxed text-muted">
              <p>Sessions are stored server-side and delivered in an HttpOnly cookie. CSRF tokens protect every mutating request.</p>
              <p>Passwords are hashed with bcrypt. Authentication attempts are rate limited per IP address.</p>
              <p>Permissions are enforced on the API for every organization-scoped request; the interface hides actions you cannot perform.</p>
              <div className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-[11.5px] text-muted">
                <UserRound className="h-3.5 w-3.5 text-faint" /> Signed in as {user?.email}
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'data' ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title="Export organization data" subtitle="JSON archive of events, clients and finance records" />
            <CardBody className="space-y-3">
              <p className="text-[11.5px] leading-relaxed text-muted">
                Owners and administrators can download a machine-readable export. Documents and uploaded files are not included in the archive.
              </p>
              {can('settings.write') ? (
                <a
                  href={organizationApi.exportUrl()}
                  className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-line-strong bg-elevated px-4 text-[13px] font-medium text-ink transition-colors hover:border-ink"
                >
                  <Download className="h-3.5 w-3.5" /> Download JSON export
                </a>
              ) : (
                <InlineNotice tone="info">Only owners and administrators can export organization data.</InlineNotice>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Audit trail" subtitle="Every sensitive change is recorded" />
            <CardBody className="space-y-3">
              <p className="text-[11.5px] leading-relaxed text-muted">
                View who created, updated or removed records across the organization. Audit entries cannot be edited.
              </p>
              <a href="/notifications" className="inline-flex text-[12px] font-medium text-ink underline-offset-2 hover:underline">
                Open the activity log
              </a>
              <div className="rounded-lg bg-surface px-3 py-2 text-[11px] text-muted">
                {titleCase(role)} access · {ROLE_DESCRIPTIONS[role]}
              </div>
            </CardBody>
          </Card>
        </div>
      ) : null}
    </Page>
  );
}
