import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, titleCase } from '@/lib/format';
import {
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
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface Drawing {
  id: string;
  number: string;
  title: string;
  discipline: string;
  category: string;
  scale: string;
  units: string;
  status: string;
  revision: string;
  building_name: string | null;
  floor_name: string | null;
  version_count: number;
  updated_at: string;
}

export function DrawingsPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Drawing | null>(null);
  const [search, setSearch] = useState('');
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: ['drawings', projectId],
    queryFn: () => api.get<{ drawings: Drawing[] }>(`/api/drawings?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/drawings/${id}`),
    onSuccess: () => {
      toast.success('Drawing archived');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['drawings', projectId] });
    },
    onError: (error) => toast.error('Could not archive drawing', errorMessage(error)),
  });

  const drawings = (list.data?.drawings ?? []).filter((drawing) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return drawing.number.toLowerCase().includes(term) || drawing.title.toLowerCase().includes(term);
  });

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Building Studio"
        title="All Drawings"
        description="Every drawing belongs to a project, building and floor. Versions keep an immutable snapshot of the geometry."
        actions={
          <>
            {has('drawings.view') && projectId ? (
              <Button
                variant="secondary"
                onClick={() => {
                  window.location.href = `/design/${drawings[0]?.id ?? ''}`;
                }}
                disabled={!drawings.length}
              >
                Open latest studio
              </Button>
            ) : null}
            {has('drawings.create') && projectId ? (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New drawing
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search drawings…" className="max-w-xs" />
      </div>

      {!projectId ? (
        <EmptyState title="Select a project" description="Drawings are organised per project, building and floor." />
      ) : list.isLoading ? (
        <Spinner label="Loading drawings" />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable<Drawing>
            columns={[
              { key: 'number', label: 'Number', width: '110px' },
              { key: 'title', label: 'Title' },
              { key: 'discipline', label: 'Discipline', render: (row) => titleCase(row.discipline) },
              { key: 'scale', label: 'Scale' },
              { key: 'revision', label: 'Rev' },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'version_count', label: 'Issues', align: 'right', render: (row) => String(row.version_count) },
              { key: 'updated_at', label: 'Updated', render: (row) => date(row.updated_at) },
              {
                key: 'actions',
                label: '',
                align: 'right',
                render: (row) => (
                  <div className="flex items-center justify-end gap-1">
                    <a
                      href={`/api/drawings/${row.id}/export.svg`}
                      className="rounded p-1 text-ink-faint hover:text-amber"
                      aria-label={`Export ${row.number} as SVG`}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    {has('drawings.delete') ? (
                      <button
                        type="button"
                        className="rounded p-1 text-ink-faint hover:text-danger"
                        aria-label={`Archive ${row.number}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteTarget(row);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ),
              },
            ]}
            rows={drawings}
            onRowClick={(row) => {
              window.location.href = `/design/${row.id}`;
            }}
            empty="No drawings yet. Create one from a template to start modelling."
          />
        </div>
      )}

      <NewDrawingModal
        open={creating}
        projectId={projectId}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          void queryClient.invalidateQueries({ queryKey: ['drawings', projectId] });
          window.location.href = `/design/${id}`;
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Archive ${deleteTarget?.number ?? 'drawing'}?`}
        message="The drawing and every issued revision remain stored for audit, but disappear from the register."
        confirmLabel="Archive drawing"
        destructive
        loading={remove.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}

function NewDrawingModal({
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
  const [form, setForm] = useState({
    number: '',
    title: '',
    discipline: 'architectural',
    template: 'grid',
    units: 'ftin',
    scale: '1:100',
  });
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ drawing: { id: string } }>('/api/drawings', {
        ...form,
        projectId,
      }),
    onSuccess: (data) => onCreated(data.drawing.id),
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New drawing"
      description="Templates seed layers and starter geometry that you can edit immediately."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>
            Create drawing
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Drawing number" required>
            <Input value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value.toUpperCase() })} placeholder="A-101" />
          </Field>
          <Field label="Title" required>
            <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ground floor plan" />
          </Field>
          <Field label="Discipline">
            <Select value={form.discipline} onChange={(event) => setForm({ ...form, discipline: event.target.value })}>
              {['architectural', 'structural', 'mep', 'civil', 'landscape', 'interior'].map((option) => (
                <option key={option} value={option}>{titleCase(option)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Template">
            <Select value={form.template} onChange={(event) => setForm({ ...form, template: event.target.value })}>
              <option value="grid">Grid only</option>
              <option value="blank">Blank</option>
              <option value="residential">Residential shell</option>
              <option value="commercial">Commercial shell</option>
            </Select>
          </Field>
          <Field label="Units">
            <Select value={form.units} onChange={(event) => setForm({ ...form, units: event.target.value })}>
              {['ftin', 'mm', 'cm', 'm', 'ft', 'in'].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
          <Field label="Scale">
            <Input value={form.scale} onChange={(event) => setForm({ ...form, scale: event.target.value })} />
          </Field>
        </div>
        <p className="text-[11px] text-ink-faint">
          Commercial shells currently reuse the residential shell geometry; adjust the model after creation.
        </p>
      </div>
    </Modal>
  );
}
