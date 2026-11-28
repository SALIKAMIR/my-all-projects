import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, MoreHorizontal, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { Badge, GenericStatusBadge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Dropdown, DropdownItem, DropdownLabel } from '../design-system/Dropdown';
import { Field, Input, Select } from '../design-system/Field';
import { ConfirmDialog, Modal } from '../design-system/Modal';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, InlineNotice, LoadingBlock } from '../design-system/States';
import { TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, teamApi } from '../services/team';
import type { Role, TeamMember } from '../types';
import { formatDate } from '../utils/format';

const INVITABLE_ROLES: Exclude<Role, 'OWNER'>[] = ['ADMIN', 'EVENT_MANAGER', 'VENUE_MANAGER', 'FINANCE_MANAGER', 'OPERATIONS_STAFF', 'VIEWER'];

export default function TeamPage() {
  const { can, user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDraft, setInviteDraft] = useState({ name: '', email: '', jobTitle: '', role: 'EVENT_MANAGER' as Exclude<Role, 'OWNER'> });
  const [inviteResult, setInviteResult] = useState<{ name: string; email: string; temporaryPassword: string | null; inviteEmailSent: boolean } | null>(null);
  const [removeMember, setRemoveMember] = useState<TeamMember | null>(null);

  const query = useQuery({ queryKey: ['team'], queryFn: () => teamApi.list() });
  const roles = useQuery({ queryKey: ['team', 'roles'], queryFn: () => teamApi.roles(), enabled: can('team.write') });

  const roleDescriptions = useMemo(
    () => new Map((roles.data?.roles ?? []).map((item) => [item.role, item.permissions])),
    [roles.data],
  );

  const invite = useMutation({
    mutationFn: () =>
      teamApi.invite({
        name: inviteDraft.name.trim(),
        email: inviteDraft.email.trim(),
        jobTitle: inviteDraft.jobTitle.trim() || undefined,
        role: inviteDraft.role,
      }),
    onSuccess: (data) => {
      setInviteOpen(false);
      setInviteResult({
        name: data.member.name,
        email: data.member.email,
        temporaryPassword: data.temporaryPassword,
        inviteEmailSent: data.inviteEmailSent,
      });
      setInviteDraft({ name: '', email: '', jobTitle: '', role: 'EVENT_MANAGER' });
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not invite the team member'),
  });

  const update = useMutation({
    mutationFn: (vars: { userId: string; body: { role?: Role; status?: string } }) => teamApi.update(vars.userId, vars.body),
    onSuccess: () => {
      toast.success('Team member updated');
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the team member'),
  });

  const remove = useMutation({
    mutationFn: (userId: string) => teamApi.remove(userId),
    onSuccess: () => {
      toast.success('Team member removed');
      setRemoveMember(null);
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not remove the team member'),
  });

  return (
    <Page>
      <PageHeader
        eyebrow="Organization"
        title="Team & access"
        description="Roles determine what each person can see and change. Access is enforced server-side."
        actions={
          can('team.write') ? (
            <Button variant="primary" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={() => setInviteOpen(true)}>
              Invite member
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <LoadingBlock rows={5} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load the team'} onRetry={() => query.refetch()} />
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <EmptyState icon={<Users className="h-5 w-5" />} title="No team members" description="Invite colleagues and assign a role." />
      ) : (
        <TableShell>
          <THead>
            <tr>
              <TH>Member</TH>
              <TH>Role</TH>
              <TH>Status</TH>
              <TH>Joined</TH>
              <TH>Last active</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data!.items.map((member) => {
              const isSelf = member.userId === user?.id;
              const isOwner = member.role === 'OWNER';
              return (
                <TR key={member.userId}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-subtle text-[11px] font-medium text-ink">
                        {member.user.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-medium text-ink">
                          {member.user.name}
                          {isSelf ? <span className="ml-1.5 text-[10.5px] font-normal text-faint">(you)</span> : null}
                        </p>
                        <p className="text-[11px] text-faint">{member.user.email}{member.user.jobTitle ? ` · ${member.user.jobTitle}` : ''}</p>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    {can('team.write') && !isOwner ? (
                      <Select
                        className="h-8 w-[172px] text-[12px]"
                        value={member.role}
                        disabled={update.isPending}
                        onChange={(event) => update.mutate({ userId: member.userId, body: { role: event.target.value as Role } })}
                      >
                        {INVITABLE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                        <option value="OWNER" disabled>
                          Owner
                        </option>
                      </Select>
                    ) : (
                      <Badge tone={isOwner ? 'ink' : 'outline'}>
                        <ShieldCheck className="mr-1 h-3 w-3" /> {ROLE_LABELS[member.role]}
                      </Badge>
                    )}
                  </TD>
                  <TD>
                    <GenericStatusBadge status={member.status} />
                  </TD>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatDate(member.createdAt, 'short')}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-faint">{member.user.lastLoginAt ? formatDate(member.user.lastLoginAt, 'short') : 'Never'}</TD>
                  <TD>
                    <div className="flex justify-end">
                      {can('team.write') && !isOwner && !isSelf ? (
                        <Dropdown
                          align="right"
                          trigger={({ toggle }) => (
                            <Button size="sm" variant="ghost" onClick={toggle} aria-label={`Actions for ${member.user.name}`}>
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        >
                          {({ close }) => (
                            <>
                              <DropdownLabel>Access</DropdownLabel>
                              <DropdownItem
                                onClick={() => {
                                  close();
                                  update.mutate({ userId: member.userId, body: { status: member.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' } });
                                }}
                              >
                                {member.status === 'SUSPENDED' ? 'Reactivate member' : 'Suspend member'}
                              </DropdownItem>
                              <DropdownItem
                                danger
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  close();
                                  setRemoveMember(member);
                                }}
                              >
                                Remove from organization
                              </DropdownItem>
                            </>
                          )}
                        </Dropdown>
                      ) : null}
                    </div>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </TableShell>
      )}

      <Card>
        <CardHeader title="What each role can do" subtitle={roles.data ? 'Live permission matrix for this workspace' : 'Base permission definitions'} />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries(ROLE_LABELS).map(([role, label]) => (
              <div key={role} className="rounded-lg border border-line px-3.5 py-3">
                <p className="text-[12px] font-medium text-ink">{label}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{ROLE_DESCRIPTIONS[role as Role]}</p>
                <p className="mt-2 text-[10px] uppercase tracking-[0.08em] text-faint">
                  {roleDescriptions.get(role as Role)?.length ?? '—'} permissions
                </p>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a team member"
        description="We'll email the invitation when email delivery is configured. If it is unavailable, a one-time temporary password is shown as a fallback for new accounts."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={invite.isPending}
              disabled={inviteDraft.name.trim().length < 2 || !inviteDraft.email.includes('@')}
              onClick={() => invite.mutate()}
            >
              Create invitation
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <InlineNotice tone="info">
            Invitations are emailed when this deployment has a transactional email provider configured. If delivery is unavailable, you can share the one-time temporary password securely.
          </InlineNotice>
          <Field label="Full name" required>
            <Input value={inviteDraft.name} onChange={(event) => setInviteDraft((draft) => ({ ...draft, name: event.target.value }))} />
          </Field>
          <Field label="Work email" required>
            <Input type="email" value={inviteDraft.email} onChange={(event) => setInviteDraft((draft) => ({ ...draft, email: event.target.value }))} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Job title">
              <Input value={inviteDraft.jobTitle} onChange={(event) => setInviteDraft((draft) => ({ ...draft, jobTitle: event.target.value }))} placeholder="Production lead" />
            </Field>
            <Field label="Role">
              <Select value={inviteDraft.role} onChange={(event) => setInviteDraft((draft) => ({ ...draft, role: event.target.value as Exclude<Role, 'OWNER'> }))}>
                {INVITABLE_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="text-[11px] leading-relaxed text-faint">{ROLE_DESCRIPTIONS[inviteDraft.role]}</p>
        </div>
      </Modal>

      <Modal
        open={Boolean(inviteResult)}
        onClose={() => setInviteResult(null)}
        title="Invitation created"
        description={inviteResult ? `${inviteResult.name} · ${inviteResult.email}` : undefined}
        footer={
          <Button variant="primary" onClick={() => setInviteResult(null)}>
            Done
          </Button>
        }
      >
        {inviteResult ? (
          <div className="space-y-4">
            <InlineNotice tone={inviteResult.inviteEmailSent ? 'info' : 'caution'}>
              {inviteResult.inviteEmailSent
                ? `An invitation email was sent to ${inviteResult.email}.`
                : inviteResult.temporaryPassword
                  ? 'No invitation email was sent — share these credentials securely.'
                  : 'No invitation email was sent. This person can sign in with their existing password.'}
            </InlineNotice>
            {inviteResult.temporaryPassword ? (
              <>
                <div className="rounded-lg border border-line bg-surface px-3.5 py-3">
                  <p className="eyebrow mb-1 flex items-center gap-1.5">
                    <KeyRound className="h-3 w-3" /> Temporary password
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <code className="font-mono text-[13px] text-ink">{inviteResult.temporaryPassword}</code>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Copy className="h-3 w-3" />}
                      onClick={() => {
                        navigator.clipboard.writeText(inviteResult.temporaryPassword!).then(
                          () => toast.success('Password copied'),
                          () => toast.error('Could not copy to clipboard'),
                        );
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-faint">This password is shown once. It cannot be retrieved later.</p>
              </>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeMember)}
        onClose={() => setRemoveMember(null)}
        onConfirm={() => removeMember && remove.mutate(removeMember.userId)}
        loading={remove.isPending}
        title={`Remove ${removeMember?.user.name ?? 'this member'}?`}
        description="They immediately lose access to this organization. Their historical audit records remain."
        confirmLabel="Remove member"
        tone="danger"
      />
    </Page>
  );
}
