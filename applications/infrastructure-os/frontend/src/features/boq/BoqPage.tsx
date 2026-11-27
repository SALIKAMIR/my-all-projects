import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatusBadge,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface Boq {
  id: string;
  title: string;
  status: string;
  revision: string;
  currency: string;
  item_count: number;
  totals: { subtotal: number; tax: number; total: number; itemCount: number } | null;
  created_at: string;
  approved_at: string | null;
}

export function BoqPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();
  const [creating, setCreating] = useState(false);

  const list = useQuery({
    queryKey: ['boqs', projectId],
    queryFn: () => api.get<{ boqs: Boq[] }>(`/api/boqs?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Commercial"
        title="Bill of Quantities"
        description="Quantity take-off with server-calculated formulas, revision control and approval locking."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {has('boq.create') && projectId ? (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New BOQ
              </Button>
            ) : null}
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Each project holds one or more BOQ revisions." />
      ) : list.isLoading ? (
        <Spinner label="Loading BOQs" />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable<Boq>
            columns={[
              { key: 'title', label: 'BOQ', render: (row) => (
                <div>
                  <p className="text-ink-soft">{row.title}</p>
                  <p className="text-[10px] text-ink-faint">Revision {row.revision} · {row.item_count} items</p>
                </div>
              ) },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'total', label: 'Total', align: 'right', render: (row) => <span className="numeric">{currency(row.totals?.total ?? 0, row.currency)}</span> },
              { key: 'created_at', label: 'Created', render: (row) => date(row.created_at) },
              { key: 'approved_at', label: 'Approved', render: (row) => (row.approved_at ? date(row.approved_at) : <Badge tone="warning">Pending</Badge>) },
            ]}
            rows={list.data?.boqs ?? []}
            onRowClick={(row) => navigate(`/boq/${row.id}`)}
            empty="No BOQ yet. Create one and add measured items."
          />
        </div>
      )}

      <NewBoqModal
        open={creating}
        projectId={projectId}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          void queryClient.invalidateQueries({ queryKey: ['boqs', projectId] });
          navigate(`/boq/${id}`);
        }}
      />
      {list.error ? <p className="text-xs text-danger">{errorMessage(list.error)}</p> : null}
    </div>
  );
}

function NewBoqModal({
  open,
  projectId,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectId: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [form, setForm] = useState({ title: 'Priced Bill of Quantities', description: '', taxPercent: '5', currency: 'INR' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api.post<{ boq: { id: string } }>('/api/boqs', {
        projectId,
        title: form.title,
        description: form.description || null,
        taxPercent: Number(form.taxPercent),
        currency: form.currency.toUpperCase(),
      }),
    onSuccess: (data) => onCreated(data.boq.id),
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New bill of quantities"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create BOQ</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Title" required>
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Currency">
            <Input value={form.currency} maxLength={3} onChange={(event) => setForm({ ...form, currency: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="Tax %">
            <Input type="number" min="0" max="100" value={form.taxPercent} onChange={(event) => setForm({ ...form, taxPercent: event.target.value })} />
          </Field>
        </div>
        <Field label="Description">
          <Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </Field>
        <p className="text-[11px] text-ink-faint">New BOQs start as draft revision A and stay editable until approved.</p>
      </div>
    </Modal>
  );
}

export function BoqLinkList() {
  return <Link to="/boq" className="text-amber hover:underline">{titleCase('bill of quantities')}</Link>;
}
