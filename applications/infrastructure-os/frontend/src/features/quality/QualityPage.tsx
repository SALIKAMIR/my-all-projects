import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, number, titleCase } from '@/lib/format';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

type Tab = 'inspections' | 'ncrs' | 'actions' | 'safety' | 'incidents';

const TABS: Tab[] = ['inspections', 'ncrs', 'actions', 'safety', 'incidents'];

interface QualityOverview {
  inspections: { id: string; number: string; title: string; status: string; result: string | null; location: string | null; scheduled_date: string | null; discipline: string | null }[];
  ncrs: { id: string; number: string; title: string; severity: string; status: string; created_at: string }[];
  correctiveActions: { id: string; title: string; status: string; due_date: string | null; owner_name: string | null }[];
  templates: { id: string; name: string; discipline: string; requires_professional_validation: boolean }[];
  safety: { id: string; type: string; title: string; severity: string; status: string; record_date: string }[];
  incidents: { id: string; number: string; title: string; severity: string; incident_date: string; lost_time_days: number }[];
  summary: { openInspections: number; failedInspections: number; openNcrs: number; openSafety: number; lostTimeIncidents: number };
}

export function QualityPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const requestedTab = params.get('tab');
  const initialTab = TABS.includes(requestedTab as Tab) ? (requestedTab as Tab) : 'inspections';
  const [tab, setTabState] = useState<Tab>(initialTab);

  const setTab = (next: Tab) => {
    setTabState(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams, { replace: true });
  };

  useEffect(() => {
    if (requestedTab && TABS.includes(requestedTab as Tab)) setTabState(requestedTab as Tab);
  }, [requestedTab]);
  const [creating, setCreating] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();

  const overview = useQuery({
    queryKey: ['quality', projectId],
    queryFn: () => api.get<QualityOverview>(`/api/quality/overview?projectId=${projectId}`),
    enabled: Boolean(projectId) && has('quality.view'),
  });

  const complete = useMutation({
    mutationFn: (input: { id: string; result: string }) =>
      api.post(`/api/quality/inspections/${input.id}/complete`, { result: input.result }),
    onSuccess: () => {
      toast.success('Inspection completed');
      void queryClient.invalidateQueries({ queryKey: ['quality', projectId] });
    },
    onError: (error) => toast.error('Could not complete inspection', errorMessage(error)),
  });

  if (!has('quality.view')) {
    return <EmptyState title="Quality data is restricted" description="Your role does not include quality.view." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Quality, safety & environment"
        title="Quality & Safety"
        description="Inspection pipeline, non-conformance register, corrective actions and safety findings."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {has('quality.create') ? (
              <Button variant="primary" disabled={!projectId} onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New inspection
              </Button>
            ) : null}
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Quality records are project-scoped." />
      ) : overview.isLoading ? (
        <Spinner label="Loading quality records" />
      ) : overview.error ? (
        <EmptyState title="Quality data unavailable" description={errorMessage(overview.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Open inspections" value={number(overview.data?.summary.openInspections ?? 0)} />
            <StatCard label="Failed inspections" value={number(overview.data?.summary.failedInspections ?? 0)} tone="danger" />
            <StatCard label="Open NCRs" value={number(overview.data?.summary.openNcrs ?? 0)} tone="warning" />
            <StatCard label="Open safety findings" value={number(overview.data?.summary.openSafety ?? 0)} tone="warning" />
            <StatCard label="Lost-time incidents" value={number(overview.data?.summary.lostTimeIncidents ?? 0)} tone="danger" />
          </div>

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'inspections', label: 'Inspections', count: overview.data?.inspections.length },
              { value: 'ncrs', label: 'NCRs', count: overview.data?.ncrs.length },
              { value: 'actions', label: 'Actions', count: overview.data?.correctiveActions.length },
              { value: 'safety', label: 'Safety', count: overview.data?.safety.length },
              { value: 'incidents', label: 'Incidents', count: overview.data?.incidents.length },
            ]}
          />

          {tab === 'inspections' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'Number' },
                  { key: 'title', label: 'Inspection' },
                  { key: 'location', label: 'Location', render: (row) => String(row.location ?? '—') },
                  { key: 'scheduled_date', label: 'Scheduled', render: (row) => (row.scheduled_date ? date(row.scheduled_date) : '—') },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  { key: 'result', label: 'Result', render: (row) => <StatusBadge status={row.result ?? 'pending'} /> },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) =>
                      has('quality.edit') && !['completed', 'cancelled'].includes(row.status) ? (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => complete.mutate({ id: row.id, result: 'pass' })}>Pass</Button>
                          <Button size="sm" variant="ghost" onClick={() => complete.mutate({ id: row.id, result: 'fail' })}>Fail</Button>
                        </div>
                      ) : null,
                  },
                ]}
                rows={overview.data?.inspections ?? []}
                empty="No inspections yet."
              />
            </Card>
          ) : null}

          {tab === 'ncrs' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'NCR' },
                  { key: 'title', label: 'Non-conformance' },
                  { key: 'severity', label: 'Severity', render: (row) => <StatusBadge status={row.severity} /> },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  { key: 'created_at', label: 'Raised', render: (row) => date(row.created_at) },
                ]}
                rows={overview.data?.ncrs ?? []}
                empty="No non-conformance reports."
              />
            </Card>
          ) : null}

          {tab === 'actions' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'title', label: 'Action' },
                  { key: 'owner_name', label: 'Owner', render: (row) => String(row.owner_name ?? '—') },
                  { key: 'due_date', label: 'Due', render: (row) => (row.due_date ? date(row.due_date) : '—') },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                ]}
                rows={overview.data?.correctiveActions ?? []}
                empty="No corrective actions."
              />
            </Card>
          ) : null}

          {tab === 'safety' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'record_date', label: 'Date', render: (row) => date(row.record_date) },
                  { key: 'type', label: 'Type', render: (row) => titleCase(String(row.type)) },
                  { key: 'title', label: 'Finding' },
                  { key: 'severity', label: 'Severity', render: (row) => <StatusBadge status={row.severity} /> },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                ]}
                rows={overview.data?.safety ?? []}
                empty="No safety records."
              />
            </Card>
          ) : null}

          {tab === 'incidents' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'incident_date', label: 'Date', render: (row) => date(row.incident_date) },
                  { key: 'number', label: 'Number' },
                  { key: 'title', label: 'Incident' },
                  { key: 'severity', label: 'Severity', render: (row) => <StatusBadge status={row.severity} /> },
                  { key: 'lost_time_days', label: 'Lost days', align: 'right' },
                ]}
                rows={overview.data?.incidents ?? []}
                empty="No incidents recorded."
              />
            </Card>
          ) : null}
        </>
      )}

      <InspectionModal
        open={creating}
        projectId={projectId}
        templates={overview.data?.templates ?? []}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          void queryClient.invalidateQueries({ queryKey: ['quality', projectId] });
        }}
      />
    </div>
  );
}

function InspectionModal({
  open,
  projectId,
  templates,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectId: string;
  templates: { id: string; name: string }[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ title: '', templateId: '', location: '', scheduledDate: '', notes: '' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api.post('/api/quality/inspections', {
        projectId,
        title: form.title,
        templateId: form.templateId || null,
        location: form.location || null,
        scheduledDate: form.scheduledDate || null,
        notes: form.notes || null,
      }),
    onSuccess: () => {
      toast.success('Inspection scheduled');
      onCreated();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule inspection"
      description="Checklist items are copied from the selected template."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create inspection</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Title" required>
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Template">
            <Select value={form.templateId} onChange={(event) => setForm({ ...form, templateId: event.target.value })}>
              <option value="">No template</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Location">
            <Input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
          </Field>
        </div>
        <Field label="Scheduled date">
          <Input type="date" value={form.scheduledDate} onChange={(event) => setForm({ ...form, scheduledDate: event.target.value })} />
        </Field>
        <Field label="Notes">
          <Textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
