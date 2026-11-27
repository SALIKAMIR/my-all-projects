import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, number, titleCase } from '@/lib/format';
import type { ResourceListResponse, ResourceMeta } from '@/lib/types';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useResourceMeta } from '@/features/resources/ResourceWorkspace';

interface BoqOption {
  id: string;
  title: string;
  revision: string;
  status: string;
  currency: string;
}

export function TakeoffPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const queryClient = useQueryClient();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [attaching, setAttaching] = useState<Record<string, unknown> | null>(null);

  const meta = useResourceMeta();
  const measurementMeta = meta.data?.resources.find((resource) => resource.key === 'measurements');

  const measurements = useQuery({
    queryKey: ['resource', 'measurements', projectId],
    queryFn: () => api.get<ResourceListResponse>(`/api/resources/measurements?projectId=${projectId}&limit=200`),
    enabled: Boolean(projectId),
  });

  const boqs = useQuery({
    queryKey: ['boqs', projectId],
    queryFn: () => api.get<{ boqs: BoqOption[] }>(`/api/boqs?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const attach = useMutation({
    mutationFn: (input: { boqId: string; measurementId: string; rate: number }) =>
      api.post(`/api/boqs/${input.boqId}/items/from-measurement`, {
        measurementId: input.measurementId,
        rate: input.rate,
      }),
    onSuccess: () => {
      toast.success('Measurement attached to BOQ');
      setAttaching(null);
      void queryClient.invalidateQueries({ queryKey: ['boqs'] });
    },
    onError: (error) => toast.error('Could not attach measurement', errorMessage(error)),
  });

  const rows = measurements.data?.rows ?? [];
  const totalArea = rows.filter((row) => row.kind === 'area').reduce((sum, row) => sum + Number(row.value), 0);
  const totalVolume = rows.filter((row) => row.kind === 'volume').reduce((sum, row) => sum + Number(row.value), 0);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Commercial"
        title="Quantity Take-off"
        description="Measured quantities captured from drawings, with a one-click path into a BOQ item."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            <Button variant="primary" onClick={() => setCreating(true)} disabled={!projectId}>
              <Plus className="h-4 w-4" /> New measurement
            </Button>
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Measurements belong to a project and can reference a drawing." />
      ) : measurements.isLoading ? (
        <Spinner label="Loading measurements" />
      ) : (
        <>
          <div className="flex flex-wrap gap-2 text-xs text-ink-muted">
            <Badge>{rows.length} measurements</Badge>
            <Badge tone="info">{number(totalArea, 2)} m² area</Badge>
            <Badge tone="info">{number(totalVolume, 2)} m³ volume</Badge>
            <Badge tone="warning">{boqs.data?.boqs.length ?? 0} BOQ(s) available</Badge>
          </div>

          <div className="panel overflow-hidden">
            <DataTable
              columns={[
                { key: 'label', label: 'Measurement' },
                { key: 'kind', label: 'Kind', render: (row) => <Badge>{titleCase(String(row.kind))}</Badge> },
                { key: 'value', label: 'Value', align: 'right', render: (row) => `${number(row.value, 3)} ${String(row.unit)}` },
                { key: 'source', label: 'Source', render: (row) => titleCase(String(row.source ?? 'manual')) },
                { key: 'boq_item_id', label: 'BOQ item', render: (row) => (row.boq_item_id ? <Badge tone="positive">Attached</Badge> : <Badge tone="warning">Open</Badge>) },
                { key: 'created_at', label: 'Created', render: (row) => date(row.created_at) },
                {
                  key: 'actions',
                  label: '',
                  align: 'right',
                  render: (row) => (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={Boolean(row.boq_item_id)}
                      onClick={() => setAttaching(row)}
                    >
                      <Link2 className="h-3 w-3" /> Attach
                    </Button>
                  ),
                },
              ]}
              rows={rows}
              empty="No measurements yet. Capture one to build a priced BOQ."
            />
          </div>
        </>
      )}

      {creating && measurementMeta ? (
        <NewMeasurementModal
          projectId={projectId}
          meta={measurementMeta}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void measurements.refetch();
          }}
        />
      ) : null}

      {attaching ? (
        <AttachModal
          measurement={attaching}
          boqs={boqs.data?.boqs ?? []}
          loading={attach.isPending}
          onClose={() => setAttaching(null)}
          onAttach={(boqId, rate) => attach.mutate({ boqId, measurementId: String(attaching.id), rate })}
        />
      ) : null}
    </div>
  );
}

function NewMeasurementModal({
  projectId,
  meta,
  onClose,
  onSaved,
}: {
  projectId: string;
  meta: ResourceMeta;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ label: '', kind: 'area', value: '', unit: 'm2' });
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () =>
      api.post('/api/resources/measurements', {
        projectId,
        label: form.label,
        kind: form.kind,
        value: Number(form.value),
        unit: form.unit,
      }),
    onSuccess: () => {
      toast.success(`${meta.singular} recorded`);
      onSaved();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="New measurement"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Save measurement</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Label" required>
          <Input value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} placeholder="Ground floor slab area" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kind">
            <Select
              value={form.kind}
              onChange={(event) => {
                const kind = event.target.value;
                setForm({
                  ...form,
                  kind,
                  unit: kind === 'area' ? 'm2' : kind === 'volume' ? 'm3' : kind === 'count' ? 'no' : 'm',
                });
              }}
            >
              {['length', 'area', 'volume', 'count'].map((kind) => (
                <option key={kind} value={kind}>{titleCase(kind)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Unit">
            <Input value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} />
          </Field>
        </div>
        <Field label="Value" required>
          <Input type="number" min="0" step="0.0001" value={form.value} onChange={(event) => setForm({ ...form, value: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function AttachModal({
  measurement,
  boqs,
  loading,
  onClose,
  onAttach,
}: {
  measurement: Record<string, unknown>;
  boqs: BoqOption[];
  loading: boolean;
  onClose: () => void;
  onAttach: (boqId: string, rate: number) => void;
}) {
  const [boqId, setBoqId] = useState(boqs[0]?.id ?? '');
  const [rate, setRate] = useState('0');
  return (
    <Modal
      open
      onClose={onClose}
      title="Attach measurement to BOQ"
      description={`${String(measurement.label)} · ${number(measurement.value, 3)} ${String(measurement.unit)}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={loading} disabled={!boqId} onClick={() => onAttach(boqId, Number(rate))}>
            Add BOQ item
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Bill of quantities">
          <Select value={boqId} onChange={(event) => setBoqId(event.target.value)}>
            {boqs.map((boq) => (
              <option key={boq.id} value={boq.id}>{boq.title} (rev {boq.revision})</option>
            ))}
          </Select>
        </Field>
        <Field label="Rate" hint="Applied to the measured quantity; leave zero to price later.">
          <Input type="number" min="0" step="0.01" value={rate} onChange={(event) => setRate(event.target.value)} />
        </Field>
        {!boqs.length ? <p className="text-xs text-ink-muted">Create a BOQ for this project first.</p> : null}
        <p className="text-[11px] text-ink-faint">
          The server verifies the measurement belongs to the same project, inserts the item with the measured quantity
          and locks the measurement to that item.
        </p>
      </div>
    </Modal>
  );
}
