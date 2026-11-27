import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import type { ResourceField, ResourceListResponse, ResourceMeta } from '@/lib/types';
import { currency, date, dateTime, number, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatusBadge,
} from '@/components/ui/primitives';
import { DataTable, Pagination, type Column } from '@/components/ui/table';
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { ResourceForm } from './ResourceForm';

export function useResourceMeta() {
  return useQuery({
    queryKey: ['resource-meta'],
    queryFn: () => api.get<{ resources: ResourceMeta[] }>('/api/resources'),
    staleTime: 5 * 60_000,
  });
}

function renderValue(field: ResourceField | undefined, value: unknown) {
  if (value === null || value === undefined || value === '') return <span className="text-ink-faint">—</span>;
  if (!field) return String(value);
  if (field.type === 'money') return currency(value);
  if (field.type === 'number') return number(value, Number.isInteger(Number(value)) ? 0 : 2);
  if (field.type === 'date') return date(value);
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (field.type === 'tags' && Array.isArray(value)) return value.join(', ');
  if (field.type === 'json') return <span className="font-mono text-[11px]">{JSON.stringify(value).slice(0, 60)}</span>;
  return String(value);
}

export function ResourceWorkspace({
  resourceKey,
  overrideTitle,
  overrideDescription,
  lockedProjectId,
  hideHeader = false,
}: {
  resourceKey: string;
  overrideTitle?: string;
  overrideDescription?: string;
  lockedProjectId?: string;
  hideHeader?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const projectId = lockedProjectId ?? params.get('projectId') ?? '';
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<string | null>(null);
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [statusFilter, setStatusFilter] = useState('');
  const [modal, setModal] = useState<{ mode: 'create' | 'edit' | 'view'; row?: Record<string, unknown> } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);

  const { data: metaData, isLoading: metaLoading, error: metaError } = useResourceMeta();
  const meta = metaData?.resources.find((resource) => resource.key === resourceKey);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const needsProject = meta?.scope === 'project';
  const queryEnabled = Boolean(meta) && (!needsProject || Boolean(projectId));

  const list = useQuery({
    queryKey: ['resource', resourceKey, projectId, page, debounced, sort, dir, statusFilter],
    queryFn: () => {
      const query = new URLSearchParams({ page: String(page), limit: '50' });
      if (projectId) query.set('projectId', projectId);
      if (debounced) query.set('q', debounced);
      if (sort) {
        query.set('sort', sort);
        query.set('dir', dir);
      }
      if (statusFilter && meta?.statusField) query.set(meta.statusField, statusFilter);
      return api.get<ResourceListResponse>(`/api/resources/${resourceKey}?${query.toString()}`);
    },
    enabled: queryEnabled,
    placeholderData: (previous) => previous,
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/resources/${resourceKey}/${id}`),
    onSuccess: () => {
      toast.success(`${meta?.singular ?? 'Record'} removed`);
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['resource', resourceKey] });
    },
    onError: (error) => toast.error('Could not delete record', errorMessage(error)),
  });

  const columns = useMemo<Column<Record<string, unknown>>[]>(() => {
    if (!meta) return [];
    return meta.listColumns.map((key) => {
      const field = meta.fields[key];
      const isStatus = key === 'status';
      return {
        key,
        label: field?.label ?? (key.endsWith('_at') ? `${titleCase(key.replace('_at', ''))} (time)` : titleCase(key)),
        sortable: true,
        align: field?.type === 'money' || field?.type === 'number' ? 'right' : 'left',
        render: (row) => {
          if (isStatus) return <StatusBadge status={row[key]} />;
          if (field?.type === 'ref') {
            const labels = list.data?.refs?.[key];
            return labels?.[String(row[key])] ?? <span className="text-ink-faint">—</span>;
          }
          if (key.endsWith('_at') && field?.type !== 'date') return dateTime(row[key]);
          return renderValue(field, row[key]);
        },
      };
    });
  }, [meta, list.data?.refs]);

  if (metaLoading) return <Spinner label="Loading workspace" />;
  if (metaError) {
    return (
      <div className="panel p-6 text-sm text-danger">
        Could not load resource metadata: {errorMessage(metaError)}
      </div>
    );
  }
  if (!meta) {
    return <EmptyState title="Module not available" description="This resource is not exposed to your role." />;
  }

  const statusOptions = meta.statusField ? meta.fields[meta.statusField]?.options ?? [] : [];

  return (
    <div className="space-y-4">
      {hideHeader ? null : (
        <PageHeader
          title={overrideTitle ?? meta.label}
          description={overrideDescription ?? meta.description}
          actions={
            <>
              {needsProject ? (
                <ProjectPicker
                  value={projectId}
                  onChange={(next) => {
                    const nextParams = new URLSearchParams(params);
                    if (next) nextParams.set('projectId', next);
                    else nextParams.delete('projectId');
                    setParams(nextParams);
                    setPage(1);
                  }}
                />
              ) : null}
              {meta.canCreate ? (
                <Button variant="primary" onClick={() => setModal({ mode: 'create' })}>
                  <Plus className="h-4 w-4" /> New {meta.singular.toLowerCase()}
                </Button>
              ) : null}
            </>
          }
        />
      )}

      {meta.readOnly ? (
        <div className="flex items-start gap-2 rounded-md border border-hairline-strong bg-surface-raised/60 px-3 py-2 text-xs text-ink-muted">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber" />
          <span>
            {meta.singular} records are created and changed from their dedicated workspace so business rules stay
            enforced. This register is read-only.
          </span>
        </div>
      ) : null}

      {needsProject && !projectId ? (
        <EmptyState
          title="Select a project"
          description="This register is scoped to a single project. Choose one to continue."
          action={
            <ProjectPicker
              value={projectId}
              onChange={(next) => {
                const nextParams = new URLSearchParams(params);
                nextParams.set('projectId', next);
                setParams(nextParams);
              }}
            />
          }
        />
      ) : (
        <div className="panel overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-hairline p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={`Search ${meta.label.toLowerCase()}…`}
                className="pl-8"
                aria-label="Search records"
              />
            </div>
            {hideHeader && needsProject ? (
              <ProjectPicker
                value={projectId}
                onChange={(next) => {
                  const nextParams = new URLSearchParams(params);
                  if (next) nextParams.set('projectId', next);
                  else nextParams.delete('projectId');
                  setParams(nextParams);
                  setPage(1);
                }}
              />
            ) : null}
            {hideHeader && meta.canCreate ? (
              <Button variant="primary" onClick={() => setModal({ mode: 'create' })}>
                <Plus className="h-4 w-4" /> New {meta.singular.toLowerCase()}
              </Button>
            ) : null}
            {statusOptions.length ? (
              <Select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                className="w-auto min-w-[150px]"
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {titleCase(option)}
                  </option>
                ))}
              </Select>
            ) : null}
            <Badge>{list.data?.total ?? 0} records</Badge>
          </div>

          <DataTable
            columns={columns}
            rows={list.data?.rows ?? []}
            loading={list.isLoading}
            sort={sort ?? meta.defaultSort}
            dir={dir}
            onSort={(key) => {
              if (sort === key) setDir(dir === 'asc' ? 'desc' : 'asc');
              else {
                setSort(key);
                setDir('asc');
              }
            }}
            onRowClick={(row) => setModal({ mode: meta.canEdit ? 'edit' : 'view', row })}
            empty={
              <div className="flex flex-col items-center gap-2">
                <span>
                  {debounced ? `No ${meta.label.toLowerCase()} match “${debounced}”.` : `No ${meta.label.toLowerCase()} yet.`}
                </span>
                {meta.canCreate ? (
                  <Button size="sm" variant="subtle" onClick={() => setModal({ mode: 'create' })}>
                    <Plus className="h-3.5 w-3.5" /> Create the first one
                  </Button>
                ) : null}
              </div>
            }
          />
          <Pagination page={page} limit={50} total={list.data?.total ?? 0} onPage={setPage} />
          {list.error ? <p className="px-3 pb-3 text-xs text-danger">{errorMessage(list.error)}</p> : null}
        </div>
      )}

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={
          modal?.mode === 'create'
            ? `New ${meta.singular.toLowerCase()}`
            : modal?.mode === 'edit'
              ? `Edit ${meta.singular.toLowerCase()}`
              : `${meta.singular} details`
        }
        description={modal?.mode === 'view' ? 'Read-only view of the stored record.' : undefined}
        size="lg"
        footer={
          modal?.mode === 'edit' && meta.canDelete ? (
            <Button
              variant="danger"
              onClick={() => {
                setDeleteTarget(modal.row ?? null);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          ) : null
        }
      >
        {modal?.mode === 'view' && modal.row ? (
          <dl className="grid grid-cols-2 gap-x-4">
            {Object.entries(meta.fields).map(([key, field]) => (
              <div key={key} className="border-b border-hairline/60 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-ink-faint">{field.label}</dt>
                <dd className="mt-0.5 break-words text-sm text-ink-soft">
                  {field.type === 'ref'
                    ? (list.data?.refs?.[key]?.[String(modal.row?.[key])] ?? '—')
                    : renderValue(field, modal.row?.[key])}
                </dd>
              </div>
            ))}
            {!meta.canEdit ? <p className="col-span-2 pt-3 text-xs text-ink-muted">Your role has read-only access.</p> : null}
          </dl>
        ) : modal ? (
          <>
            {modal.mode === 'edit' ? (
              <div className="mb-3 flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setModal({ ...modal, mode: 'view' })}>
                  <Pencil className="h-3 w-3" /> Show all values
                </Button>
              </div>
            ) : null}
            <ResourceForm
              meta={meta}
              initial={modal.row}
              projectId={projectId}
              onCancel={() => setModal(null)}
              onSaved={() => {
                toast.success(modal.mode === 'create' ? `${meta.singular} created` : `${meta.singular} updated`);
                setModal(null);
                void queryClient.invalidateQueries({ queryKey: ['resource', resourceKey] });
              }}
            />
          </>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${meta.singular.toLowerCase()}?`}
        message="This action is recorded in the audit log. Related records may prevent deletion."
        confirmLabel="Delete record"
        destructive
        loading={remove.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget?.id && remove.mutate(String(deleteTarget.id))}
      />
    </div>
  );
}
