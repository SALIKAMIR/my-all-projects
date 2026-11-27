import { useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Mail, Palette, Plug, Plus, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, dateTime, number, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { DataTable, Pagination } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';
import { useProjects } from '@/components/ProjectPicker';
import { AppearancePanel } from '@/components/layout/AppearancePanel';
import { IN_STATES } from '@/lib/india';

type Section = 'company' | 'users' | 'roles' | 'integrations' | 'audit' | 'backup' | 'appearance';

const SECTIONS: { value: Section; label: string; permission: string }[] = [
  { value: 'appearance', label: 'Appearance', permission: '' },
  { value: 'company', label: 'Company', permission: 'company.view' },
  { value: 'users', label: 'Users', permission: 'users.view' },
  { value: 'roles', label: 'Roles', permission: 'roles.view' },
  { value: 'integrations', label: 'Integrations', permission: 'integrations.view' },
  { value: 'audit', label: 'Audit log', permission: 'audit.view' },
  { value: 'backup', label: 'Backup', permission: 'company.edit' },
];

export function SettingsPage() {
  const params = useParams();
  const navigate = useNavigate();
  const { has } = useAuth();
  const section = (params.section as Section) || 'company';
  const visible = SECTIONS.filter((item) => !item.permission || has(item.permission));

  if (!visible.length) {
    return <EmptyState title="Administration is restricted" description="Your role does not include any administration permissions." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Administration"
        title="Workspace Settings"
        description="Workspace identity, appearance, membership, roles, integrations and the immutable audit trail."
      />
      <Tabs<Section>
        value={section}
        onChange={(value) => navigate(`/settings/${value}`)}
        tabs={visible.map((item) => ({ value: item.value, label: item.label }))}
      />
      {section === 'appearance' ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-2">
            <div className="mb-3 flex items-center gap-2 border-b border-hairline/60 pb-2.5">
              <Palette className="h-4 w-4 accent-text" />
              <div>
                <h2 className="text-[13px] font-semibold text-ink">Workspace appearance</h2>
                <p className="text-[11px] text-ink-muted">Visual identity, density and engineering drawing defaults.</p>
              </div>
            </div>
            <AppearancePanel />
          </Card>
          <Card className="h-fit p-4">
            <h2 className="text-[13px] font-semibold text-ink">Theme architecture</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              ESSENZIAT uses seven coordinated colour families. Each workspace keeps a distinct accent and ambient
              composition while sharing one component language.
            </p>
            <ul className="mt-3 space-y-1.5 text-[11px] text-ink-muted">
              {[
                ['Graphite', 'Structure, surfaces, typography', '#465664'],
                ['Engineering blue', 'Primary interaction, technical data', '#4B98FF'],
                ['Teal', 'Coordination, measurement', '#1FC9BC'],
                ['Amber', 'Construction activity, attention', '#F2942B'],
                ['Violet', 'Planning, AI, forecasting', '#9376F5'],
                ['Emerald', 'Verified, completed, successful', '#32B77D'],
                ['Coral red', 'Critical, safety, negative variance', '#F06A72'],
              ].map(([name, purpose, color]) => (
                <li key={name} className="flex items-start gap-2">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: color }} aria-hidden />
                  <span>
                    <span className="block font-medium text-ink-soft">{name}</span>
                    <span className="block text-[10px] text-ink-faint">{purpose}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-hairline/60 pt-2.5 text-[10px] leading-relaxed text-ink-faint">
              Drawing and model colours are independent of interface accents. Object colours can use any custom HEX,
              RGB or HSL value from the engineering colour picker.
            </p>
          </Card>
        </div>
      ) : null}
      {section === 'company' ? <CompanySection /> : null}
      {section === 'users' ? <UsersSection /> : null}
      {section === 'roles' ? <RolesSection /> : null}
      {section === 'integrations' ? <IntegrationsSection /> : null}
      {section === 'audit' ? <AuditSection /> : null}
      {section === 'backup' ? <BackupSection /> : null}
    </div>
  );
}

interface Company {
  id: string;
  name: string;
  legal_name: string | null;
  registration_number: string | null;
  tax_id: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address_line1: string | null;
  city: string | null;
  country: string | null;
  state_code: string | null;
  district: string | null;
  gstin: string | null;
  pan: string | null;
  currency: string;
  timezone: string;
  project_count: number;
  member_count: number;
  is_sample: boolean;
  created_at: string;
}

function CompanySection() {
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const company = useQuery({ queryKey: ['company'], queryFn: () => api.get<{ company: Company }>('/api/companies/current') });
  const [form, setForm] = useState<Record<string, string> | null>(null);

  const values = form ?? {
    name: company.data?.company.name ?? '',
    legalName: company.data?.company.legal_name ?? '',
    registrationNumber: company.data?.company.registration_number ?? '',
    taxId: company.data?.company.tax_id ?? '',
    email: company.data?.company.email ?? '',
    phone: company.data?.company.phone ?? '',
    website: company.data?.company.website ?? '',
    addressLine1: company.data?.company.address_line1 ?? '',
    city: company.data?.company.city ?? '',
    country: company.data?.company.country ?? 'India',
    stateCode: company.data?.company.state_code ?? '',
    district: company.data?.company.district ?? '',
    gstin: company.data?.company.gstin ?? '',
    pan: company.data?.company.pan ?? '',
    currency: company.data?.company.currency ?? 'INR',
    timezone: company.data?.company.timezone ?? 'Asia/Kolkata',
  };

  const save = useMutation({
    mutationFn: () => api.patch('/api/companies/current', values),
    onSuccess: () => {
      toast.success('Company profile updated');
      void queryClient.invalidateQueries({ queryKey: ['company'] });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error) => toast.error('Could not save', errorMessage(error)),
  });

  if (company.isLoading) return <Spinner label="Loading company" />;
  if (company.error || !company.data) return <EmptyState title="Company unavailable" description={errorMessage(company.error)} />;

  const record = company.data.company;

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className="p-4 lg:col-span-2">
        <h2 className="text-sm font-medium text-ink">Company profile</h2>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2">
          <Field label="Trading name" required>
            <Input value={values.name} onChange={(event) => setForm({ ...values, name: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Legal name">
            <Input value={values.legalName} onChange={(event) => setForm({ ...values, legalName: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Registration number">
            <Input value={values.registrationNumber} onChange={(event) => setForm({ ...values, registrationNumber: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Tax ID">
            <Input value={values.taxId} onChange={(event) => setForm({ ...values, taxId: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Email">
            <Input type="email" value={values.email} onChange={(event) => setForm({ ...values, email: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Phone">
            <Input value={values.phone} onChange={(event) => setForm({ ...values, phone: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Website">
            <Input value={values.website} onChange={(event) => setForm({ ...values, website: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Address">
            <Input value={values.addressLine1} onChange={(event) => setForm({ ...values, addressLine1: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="City">
            <Input value={values.city} onChange={(event) => setForm({ ...values, city: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Country">
            <Input value={values.country} onChange={(event) => setForm({ ...values, country: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="State / UT">
            <select
              value={values.stateCode}
              onChange={(event) => setForm({ ...values, stateCode: event.target.value })}
              disabled={!has('company.edit')}
              className="h-8 w-full rounded-[9px] border border-hairline-strong/70 bg-surface/60 px-2 text-[12px] text-ink"
            >
              <option value="">Select state</option>
              {IN_STATES.map((state) => (
                <option key={state.code} value={state.code}>
                  {state.name} ({state.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="District">
            <Input value={values.district} onChange={(event) => setForm({ ...values, district: event.target.value })} disabled={!has('company.edit')} />
          </Field>
          <Field label="GSTIN">
            <Input
              maxLength={15}
              placeholder="27ABCDE1234F1Z5"
              value={values.gstin}
              onChange={(event) => setForm({ ...values, gstin: event.target.value.toUpperCase() })}
              disabled={!has('company.edit')}
            />
          </Field>
          <Field label="PAN">
            <Input
              maxLength={10}
              placeholder="ABCDE1234F"
              value={values.pan}
              onChange={(event) => setForm({ ...values, pan: event.target.value.toUpperCase() })}
              disabled={!has('company.edit')}
            />
          </Field>
          <Field label="Currency (ISO code)" hint="INR is the default for Indian workspaces">
            <Input maxLength={3} value={values.currency} onChange={(event) => setForm({ ...values, currency: event.target.value.toUpperCase() })} disabled={!has('company.edit')} />
          </Field>
          <Field label="Timezone">
            <Input value={values.timezone} onChange={(event) => setForm({ ...values, timezone: event.target.value })} disabled={!has('company.edit')} />
          </Field>
        </div>
        {has('company.edit') ? (
          <div className="mt-3 flex justify-end">
            <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>Save company</Button>
          </div>
        ) : null}
      </Card>
      <Card className="p-4">
        <h2 className="text-sm font-medium text-ink">Workspace</h2>
        <dl className="mt-2 space-y-1.5 text-xs">
          {[
            ['Company ID', record.id.slice(0, 8)],
            ['Projects', number(record.project_count)],
            ['Members', number(record.member_count)],
            ['Created', date(record.created_at)],
            ['Data source', record.is_sample ? 'Baseline records' : 'Empty workspace'],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between border-b border-hairline/50 py-1">
              <dt className="text-ink-faint">{label}</dt>
              <dd className="text-ink-soft">{value}</dd>
            </div>
          ))}
        </dl>
        {record.is_sample ? (
          <p className="mt-2 rounded border border-hairline-strong/70 bg-surface-panel/60 p-2 text-[11px] text-ink-muted">
            This workspace was initialised with baseline delivery records. Start a clean workspace with{' '}
            <code className="font-mono text-ink-soft">npm run db:seed:empty</code> if you need an empty company.
          </p>
        ) : null}
      </Card>
    </div>
  );
}

interface Member {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  title: string | null;
  status: string;
  role_id: string | null;
  role_name: string | null;
  role_key: string | null;
  is_active: boolean;
  last_login_at: string | null;
  permissions_granted: string[] | null;
  permissions_revoked: string[] | null;
}

function UsersSection() {
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);

  const members = useQuery({ queryKey: ['members'], queryFn: () => api.get<{ members: Member[] }>('/api/companies/members') });
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api.get<{ roles: { id: string; name: string; key: string }[] }>('/api/companies/roles') });
  const invitations = useQuery({ queryKey: ['invitations'], queryFn: () => api.get<{ invitations: { id: string; email: string; status: string; role_name: string | null; expires_at: string; created_at: string }[] }>('/api/companies/invitations') });

  const update = useMutation({
    mutationFn: (input: { id: string; roleId?: string; status?: string }) =>
      api.patch(`/api/companies/members/${input.id}`, { roleId: input.roleId, status: input.status }),
    onSuccess: () => {
      toast.success('Member updated');
      void queryClient.invalidateQueries({ queryKey: ['members'] });
    },
    onError: (error) => toast.error('Could not update member', errorMessage(error)),
  });

  if (members.isLoading) return <Spinner label="Loading members" />;
  if (members.error) return <EmptyState title="Members unavailable" description={errorMessage(members.error)} />;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        {has('users.create') ? (
          <Button variant="primary" onClick={() => setInviteOpen(true)}>
            <Plus className="h-4 w-4" /> Invite member
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        <DataTable<Member>
          columns={[
            { key: 'full_name', label: 'Member', render: (row) => (
              <div>
                <p className="text-ink-soft">{row.full_name}</p>
                <p className="text-[10px] text-ink-faint">{row.email}</p>
              </div>
            ) },
            { key: 'job_title', label: 'Job title', render: (row) => row.job_title ?? row.title ?? '—' },
            {
              key: 'role_name',
              label: 'Role',
              render: (row) =>
                has('users.edit') ? (
                  <Select
                    value={row.role_id ?? ''}
                    onChange={(event) => update.mutate({ id: row.id, roleId: event.target.value })}
                    className="h-7 w-[170px] text-xs"
                    aria-label={`Role for ${row.full_name}`}
                  >
                    {(roles.data?.roles ?? []).map((role) => (
                      <option key={role.id} value={role.id}>{role.name}</option>
                    ))}
                  </Select>
                ) : (
                  row.role_name ?? '—'
                ),
            },
            { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
            { key: 'last_login_at', label: 'Last login', render: (row) => (row.last_login_at ? dateTime(row.last_login_at) : 'Never') },
            {
              key: 'actions',
              label: '',
              align: 'right',
              render: (row) =>
                has('users.edit') ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => update.mutate({ id: row.id, status: row.status === 'active' ? 'suspended' : 'active' })}
                  >
                    {row.status === 'active' ? 'Suspend' : 'Reactivate'}
                  </Button>
                ) : null,
            },
          ]}
          rows={members.data?.members ?? []}
          empty="No members yet."
        />
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-1.5 border-b border-hairline px-3 py-2">
          <Mail className="h-4 w-4 text-ink-faint" />
          <h2 className="text-sm font-medium text-ink">Invitations</h2>
        </div>
        <DataTable
          columns={[
            { key: 'email', label: 'Email' },
            { key: 'role_name', label: 'Role', render: (row) => String(row.role_name ?? '—') },
            { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
            { key: 'expires_at', label: 'Expires', render: (row) => date(row.expires_at) },
            { key: 'created_at', label: 'Invited', render: (row) => date(row.created_at) },
          ]}
          rows={invitations.data?.invitations ?? []}
          empty="No invitations have been sent."
        />
      </Card>

      <InviteModal
        open={inviteOpen}
        roles={roles.data?.roles ?? []}
        onClose={() => setInviteOpen(false)}
        onInvited={() => {
          setInviteOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['invitations'] });
        }}
      />
    </div>
  );
}

function InviteModal({
  open,
  roles,
  onClose,
  onInvited,
}: {
  open: boolean;
  roles: { id: string; name: string }[];
  onClose: () => void;
  onInvited: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ email: '', roleId: roles[0]?.id ?? '', title: '' });
  const [error, setError] = useState<string | null>(null);
  const invite = useMutation({
    mutationFn: () => api.post('/api/companies/invitations', { email: form.email, roleId: form.roleId, title: form.title || undefined }),
    onSuccess: () => {
      toast.success('Invitation created', 'Share the accept link shown in the invitations table.');
      onInvited();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite a member"
      description="Invitations expire and must be accepted with the matching email address."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={invite.isPending} onClick={() => invite.mutate()}>Send invitation</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Email" required>
          <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="Role" required>
          <Select value={form.roleId} onChange={(event) => setForm({ ...form, roleId: event.target.value })}>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>{role.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Title">
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </Field>
        <p className="text-[11px] text-ink-faint">
          SMTP delivery is optional. Without SMTP the invitation is stored and its link must be shared manually.
        </p>
      </div>
    </Modal>
  );
}

function RolesSection() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['roles'],
    queryFn: () => api.get<{ roles: { id: string; key: string; name: string; description: string | null; is_system: boolean; permissions: string[]; member_count: number }[] }>('/api/companies/roles'),
  });

  if (isLoading) return <Spinner label="Loading roles" />;
  if (error) return <EmptyState title="Roles unavailable" description={errorMessage(error)} />;

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {(data?.roles ?? []).map((role) => (
        <Card key={role.id} className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-ink">{role.name}</p>
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">{role.key}</p>
            </div>
            {role.is_system ? <Badge tone="info">System</Badge> : <Badge>{role.member_count} members</Badge>}
          </div>
          <p className="mt-1 text-[11px] text-ink-muted">{role.description ?? 'No description'}</p>
          <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-faint">
            <ShieldCheck className="h-3 w-3" /> {role.permissions.length} permissions
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {role.permissions.slice(0, 6).map((permission) => (
              <span key={permission} className="rounded bg-surface-hover px-1 py-0.5 text-[9px] text-ink-muted">{permission}</span>
            ))}
            {role.permissions.length > 6 ? <span className="text-[9px] text-ink-faint">+{role.permissions.length - 6} more</span> : null}
          </div>
        </Card>
      ))}
    </div>
  );
}

interface Integration {
  id: string;
  key: string;
  name: string;
  category: string;
  status: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

function IntegrationsSection() {
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => api.get<{ integrations: Integration[]; environment: { storageDriver: string; smtpConfigured: boolean; aiKeyConfigured: boolean } }>('/api/integrations'),
  });

  const toggle = useMutation({
    mutationFn: (input: { id: string; enabled: boolean }) => api.patch(`/api/integrations/${input.id}`, { enabled: input.enabled }),
    onSuccess: () => {
      toast.success('Integration updated');
      void queryClient.invalidateQueries({ queryKey: ['integrations'] });
    },
    onError: (err) => toast.error('Could not update integration', errorMessage(err)),
  });

  if (isLoading) return <Spinner label="Loading integrations" />;
  if (error) return <EmptyState title="Integrations unavailable" description={errorMessage(error)} />;

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <h2 className="text-sm font-medium text-ink">Environment</h2>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <Badge tone="info">Storage: {data?.environment.storageDriver}</Badge>
          <Badge tone={data?.environment.smtpConfigured ? 'positive' : 'warning'}>SMTP: {data?.environment.smtpConfigured ? 'configured' : 'not configured'}</Badge>
          <Badge tone={data?.environment.aiKeyConfigured ? 'positive' : 'warning'}>AI key: {data?.environment.aiKeyConfigured ? 'configured' : 'not configured'}</Badge>
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">
          Secrets belong in environment variables or the AI provider settings, never in integration configuration.
        </p>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {(data?.integrations ?? []).map((integration) => (
          <Card key={integration.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plug className="h-4 w-4 text-ink-faint" />
                <div>
                  <p className="text-sm text-ink">{integration.name}</p>
                  <p className="text-[10px] uppercase tracking-wider text-ink-faint">{integration.category}</p>
                </div>
              </div>
              <StatusBadge status={integration.status} />
            </div>
            <dl className="mt-2 space-y-1 text-[11px]">
              {Object.entries(integration.config ?? {}).map(([key, value]) => (
                <div key={key} className="flex justify-between gap-2">
                  <dt className="text-ink-faint">{titleCase(key)}</dt>
                  <dd className="truncate text-ink-muted">{String(value ?? '—')}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 flex items-center justify-between">
              {integration.key === 'ai-provider' ? (
                <Link to="/assistant" className="flex items-center gap-1 text-[11px] text-amber hover:underline">
                  Configure in AI Assistant <ExternalLink className="h-2.5 w-2.5" />
                </Link>
              ) : (
                <span className="text-[10px] text-ink-faint">
                  {integration.enabled ? 'Enabled' : 'Disabled'}
                </span>
              )}
              {has('integrations.edit') ? (
                <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: integration.id, enabled: !integration.enabled })}>
                  {integration.enabled ? 'Disable' : 'Enable'}
                </Button>
              ) : null}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

interface AuditRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string | null;
  user_name: string | null;
  project_code: string | null;
  ip: string | null;
  created_at: string;
}

function AuditSection() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [projectId, setProjectId] = useState('');
  const projects = useProjects();

  const query = useQuery({
    queryKey: ['audit', page, action, search, projectId],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (action) params.set('action', action);
      if (search) params.set('q', search);
      if (projectId) params.set('projectId', projectId);
      return api.get<{ rows: AuditRow[]; total: number }>(`/api/companies/audit?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const rows = useMemo(() => query.data?.rows ?? [], [query.data?.rows]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search summaries…" className="max-w-xs" />
        <Select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} className="w-auto min-w-[150px]">
          <option value="">All actions</option>
          {['create', 'update', 'delete', 'approve', 'reject', 'login', 'export', 'archive'].map((value) => (
            <option key={value} value={value}>{titleCase(value)}</option>
          ))}
        </Select>
        <Select value={projectId} onChange={(event) => { setProjectId(event.target.value); setPage(1); }} className="w-auto min-w-[180px]">
          <option value="">All projects</option>
          {(projects.data?.projects ?? []).map((project) => (
            <option key={project.id} value={project.id}>{project.code}</option>
          ))}
        </Select>
        <Badge>{query.data?.total ?? 0} entries</Badge>
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <Spinner label="Loading audit trail" />
        ) : (
          <>
            <DataTable<AuditRow>
              columns={[
                { key: 'created_at', label: 'When', render: (row) => dateTime(row.created_at) },
                { key: 'action', label: 'Action', render: (row) => <Badge>{titleCase(row.action)}</Badge> },
                { key: 'entity_type', label: 'Entity', render: (row) => titleCase(row.entity_type) },
                { key: 'summary', label: 'Summary', render: (row) => row.summary ?? '—' },
                { key: 'user_name', label: 'User', render: (row) => row.user_name ?? 'System' },
                { key: 'project_code', label: 'Project', render: (row) => row.project_code ?? '—' },
                { key: 'ip', label: 'IP', render: (row) => row.ip ?? '—' },
              ]}
              rows={rows}
              empty="No audit entries match the filters."
            />
            <Pagination page={page} limit={50} total={query.data?.total ?? 0} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function BackupSection() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['backup-info'],
    queryFn: () => api.get<{ tables: { table: string; rows: number }[]; migrations: { name: string; applied_at: string }[]; engine: string; note: string }>('/api/workspace/backup/info'),
  });

  if (isLoading) return <Spinner label="Inspecting database" />;
  if (error) return <EmptyState title="Backup information unavailable" description={errorMessage(error)} />;

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className="p-4 lg:col-span-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Logical export</h2>
          <a
            href="/api/workspace/backup/export"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </a>
        </div>
        <p className="mt-1 text-[11px] text-ink-muted">{data?.note}</p>
        <p className="mt-2 text-[11px] text-ink-faint">Engine: {data?.engine}. Every table is exported company-scoped.</p>
        <div className="mt-3 max-h-64 overflow-y-auto scroll-thin">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-ink-faint">
                <th className="py-1">Table</th>
                <th className="py-1 text-right">Rows</th>
              </tr>
            </thead>
            <tbody>
              {(data?.tables ?? []).filter((table) => table.rows > 0).map((table) => (
                <tr key={table.table} className="border-t border-hairline/60">
                  <td className="py-1 text-ink-soft">{table.table}</td>
                  <td className="py-1 text-right tabular text-ink-muted">{table.rows}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="p-4">
        <h2 className="text-sm font-medium text-ink">Applied migrations</h2>
        <ol className="mt-2 space-y-1 text-[11px] text-ink-muted">
          {(data?.migrations ?? []).map((migration) => (
            <li key={migration.name} className="flex justify-between gap-2">
              <span className="truncate">{migration.name}</span>
              <span className="shrink-0 text-ink-faint">{date(migration.applied_at)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[10px] text-ink-faint">
          Exports are company-scoped JSON. Keep them outside the project folder and never commit them.
        </p>
      </Card>
      <RestorePanel />
    </div>
  );
}

interface BackupFile {
  exportedAt?: string;
  companyId: string;
  schemaVersion?: string;
  tables: Record<string, Record<string, unknown>[]>;
}

function RestorePanel() {
  const [file, setFile] = useState<{ name: string; backup: BackupFile; rows: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [result, setResult] = useState<{ restored: number; skipped: number; warnings: string[] } | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();

  const restore = useMutation({
    mutationFn: () =>
      api.post<{ restored: number; skipped: number; warnings: string[] }>('/api/workspace/backup/restore', {
        confirmation: 'RESTORE',
        sourceFile: file?.name,
        backup: file?.backup,
      }),
    onSuccess: (data) => {
      setResult(data);
      setConfirmation('');
      toast.success(
        `Restore complete: ${data.restored} row(s) added`,
        `${data.skipped} row(s) skipped because they already existed or referenced missing records.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['backup-info'] });
    },
    onError: (err) => toast.error('Restore failed', errorMessage(err)),
  });

  const pick = async (selected: File | undefined) => {
    setError(null);
    setResult(null);
    if (!selected) {
      setFile(null);
      return;
    }
    try {
      const parsed = JSON.parse(await selected.text()) as BackupFile;
      if (!parsed || typeof parsed !== 'object' || !parsed.tables || typeof parsed.companyId !== 'string') {
        throw new Error('This file is not an ESSENZIAT company backup.');
      }
      const rows = Object.values(parsed.tables).reduce((sum, entries) => sum + (Array.isArray(entries) ? entries.length : 0), 0);
      setFile({ name: selected.name, backup: parsed, rows });
    } catch (err) {
      setFile(null);
      setError(`Invalid backup file: ${errorMessage(err)}`);
    }
  };

  return (
    <Card className="p-4 lg:col-span-3">
      <h2 className="text-sm font-medium text-ink">Validated restore</h2>
      <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-ink-muted">
        Restoring is additive: rows are inserted only when their id does not already exist, and existing records are
        never deleted or overwritten. Unsupported tables and rows that fail a foreign-key check are reported and skipped.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
        <Field label="Backup file" hint="The JSON file produced by Export JSON">
          <input
            type="file"
            accept="application/json,.json"
            onChange={(event) => void pick(event.target.files?.[0])}
            className="block w-full text-xs text-ink-muted file:mr-2 file:rounded file:border file:border-hairline-strong file:bg-surface-panel file:px-2.5 file:py-1.5 file:text-xs file:text-ink"
          />
        </Field>
        <Field label="Type RESTORE to confirm" required hint="Required for every restore">
          <Input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="RESTORE" />
        </Field>
        <Button
          variant="primary"
          disabled={!file || confirmation !== 'RESTORE'}
          loading={restore.isPending}
          onClick={() => restore.mutate()}
        >
          Restore backup
        </Button>
      </div>
      {file ? (
        <p className="mt-3 text-[11px] text-ink-soft">
          {file.name} · {Object.keys(file.backup.tables).length} table(s) · {file.rows} row(s) · exported{' '}
          {file.backup.exportedAt ? dateTime(file.backup.exportedAt) : 'unknown date'} · schema{' '}
          {file.backup.schemaVersion ?? 'unknown'}
        </p>
      ) : null}
      {error ? <p className="mt-2 text-[11px] text-danger">{error}</p> : null}
      {result ? (
        <div className="mt-2 text-[11px] text-ink-muted">
          <p className="text-success">{result.restored} row(s) restored, {result.skipped} skipped.</p>
          {result.warnings.length ? (
            <ul className="mt-1 list-disc pl-4 text-ink-faint">
              {result.warnings.slice(0, 8).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
