import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { dateTime, titleCase } from '@/lib/format';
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
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';

interface Approval {
  id: string;
  title: string;
  entity_type: string;
  entity_id: string;
  status: string;
  notes: string | null;
  requested_by_name: string | null;
  created_at: string;
  project_code: string | null;
}

interface Step {
  id: string;
  approval_id: string;
  sequence: number;
  approver_name: string | null;
  approver_user_id: string | null;
  status: string;
  comment: string | null;
  decision_at: string | null;
}

export function ApprovalsPage() {
  const [status, setStatus] = useState('pending');
  const [deciding, setDeciding] = useState<Approval | null>(null);
  const { me, has } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();

  const list = useQuery({
    queryKey: ['approvals', status],
    queryFn: () => api.get<{ approvals: Approval[]; steps: Step[] }>(`/api/approvals?status=${status}`),
    enabled: has('approvals.view'),
  });

  const decide = useMutation({
    mutationFn: (input: { id: string; decision: 'approved' | 'rejected'; comment: string }) =>
      api.post(`/api/approvals/${input.id}/decision`, { decision: input.decision, comment: input.comment || null }),
    onSuccess: () => {
      toast.success('Decision recorded');
      setDeciding(null);
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (error) => toast.error('Decision rejected', errorMessage(error)),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/api/approvals/${id}/cancel`, {}),
    onSuccess: () => {
      toast.success('Approval request cancelled');
      void queryClient.invalidateQueries({ queryKey: ['approvals'] });
    },
    onError: (error) => toast.error('Could not cancel', errorMessage(error)),
  });

  if (!has('approvals.view')) {
    return <EmptyState title="Approvals are restricted" description="Your role does not include approvals.view." />;
  }

  const approvals = list.data?.approvals ?? [];
  const steps = list.data?.steps ?? [];
  const myPending = approvals.filter((approval) => {
    const pendingStep = steps.find((step) => step.approval_id === approval.id && step.status === 'pending');
    return approval.status === 'pending' && pendingStep && (!pendingStep.approver_user_id || pendingStep.approver_user_id === me?.user?.id);
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Governance"
        title="Approvals"
        description="Sequential approval chains. A rejection closes the request; approval advances to the next step."
        actions={
          <>
            <Tabs
              value={status}
              onChange={setStatus}
              tabs={[
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
                { value: '', label: 'All' },
              ]}
            />
          </>
        }
      />

      <Card className="p-4">
        <p className="text-[10px] uppercase tracking-wider text-ink-faint">Awaiting your decision</p>
        <p className="mt-1 text-sm text-ink-soft">
          {myPending.length ? `${myPending.length} request(s) are waiting on you.` : 'Nothing is waiting on you right now.'}
        </p>
      </Card>

      {list.isLoading ? (
        <Spinner label="Loading approvals" />
      ) : !approvals.length ? (
        <EmptyState title="No approvals" description="Approval requests raised from documents, BOQs and purchase orders appear here." />
      ) : (
        <div className="space-y-2">
          {approvals.map((approval) => {
            const chain = steps.filter((step) => step.approval_id === approval.id).sort((a, b) => a.sequence - b.sequence);
            const currentStep = chain.find((step) => step.status === 'pending');
            const canDecide =
              has('approvals.approve') &&
              approval.status === 'pending' &&
              currentStep &&
              (!currentStep.approver_user_id || currentStep.approver_user_id === me?.user?.id || has('roles.manage'));
            return (
              <Card key={approval.id} className="p-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm text-ink">{approval.title}</p>
                      <StatusBadge status={approval.status} />
                      <Badge>{titleCase(approval.entity_type)}</Badge>
                      {approval.project_code ? <Badge tone="info">{approval.project_code}</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      Requested by {approval.requested_by_name ?? '—'} · {dateTime(approval.created_at)}
                    </p>
                    {approval.notes ? <p className="mt-1 text-xs text-ink-muted">{approval.notes}</p> : null}
                    <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {chain.map((step) => (
                        <li
                          key={step.id}
                          className={`rounded border px-1.5 py-0.5 ${
                            step.status === 'approved'
                              ? 'border-approve/30 text-approve'
                              : step.status === 'rejected'
                                ? 'border-danger/30 text-danger'
                                : 'border-hairline-strong text-ink-muted'
                          }`}
                        >
                          {step.sequence}. {step.approver_name ?? 'Any approver'} · {step.status}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {canDecide ? (
                      <>
                        <Button size="sm" variant="primary" onClick={() => setDeciding(approval)}>
                          <Check className="h-3 w-3" /> Decide
                        </Button>
                        {has('approvals.create') ? (
                          <Button size="sm" variant="ghost" onClick={() => cancel.mutate(approval.id)}>
                            <X className="h-3 w-3" /> Cancel
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {deciding ? (
        <DecisionModal
          approval={deciding}
          loading={decide.isPending}
          onClose={() => setDeciding(null)}
          onDecide={(decision, comment) => decide.mutate({ id: deciding.id, decision, comment })}
        />
      ) : null}
    </div>
  );
}

function DecisionModal({
  approval,
  loading,
  onClose,
  onDecide,
}: {
  approval: Approval;
  loading: boolean;
  onClose: () => void;
  onDecide: (decision: 'approved' | 'rejected', comment: string) => void;
}) {
  const [decision, setDecision] = useState<'approved' | 'rejected'>('approved');
  const [comment, setComment] = useState('');
  return (
    <Modal
      open
      onClose={onClose}
      title="Record decision"
      description={approval.title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant={decision === 'rejected' ? 'danger' : 'primary'}
            loading={loading}
            onClick={() => onDecide(decision, comment)}
          >
            {decision === 'rejected' ? 'Reject request' : 'Approve'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Decision">
          <Select value={decision} onChange={(event) => setDecision(event.target.value as 'approved' | 'rejected')}>
            <option value="approved">Approve</option>
            <option value="rejected">Reject</option>
          </Select>
        </Field>
        <Field label="Comment" hint="Stored with the approval step and audit trail.">
          <Textarea rows={3} value={comment} onChange={(event) => setComment(event.target.value)} />
        </Field>
        <p className="text-[11px] text-ink-faint">The server verifies that you own the current pending step.</p>
      </div>
    </Modal>
  );
}
