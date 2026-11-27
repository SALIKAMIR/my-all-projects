/**
 * Model Revisions — immutable snapshots of the model element set.
 *
 * Revisions are append-only: creating one copies the current element set into a
 * new record. Historical records are read, compared and inspected, never
 * overwritten or restored in place.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, GitBranch, GitCompare, History, Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, EmptyState, Field, Input, PageHeader, Select, Spinner, StatCard } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';

interface RevisionRow {
  id: string;
  code: string;
  description: string | null;
  created_at: string;
  drawing_id: string;
  element_count: number;
  created_by_name: string | null;
}

interface SnapshotElement {
  id?: string;
  source_element_id?: string;
  type?: string;
  name?: string;
  status?: string;
  floor_id?: string | null;
  material_id?: string | null;
}

interface RevisionDetail {
  revision: {
    id: string;
    code: string;
    description: string | null;
    created_at: string;
    elements: SnapshotElement[] | null;
    element_properties: unknown;
  };
}

interface CompareResult {
  from: { id: string; code: string; createdAt: string };
  to: { id: string; code: string; createdAt: string };
  added: { key: string; type?: string; name?: string }[];
  removed: { key: string; type?: string; name?: string }[];
  modified: { key: string; before?: SnapshotElement; after?: SnapshotElement }[];
  unchanged: number;
}

export function ModelRevisionsPage({ drawingId = '' }: { drawingId?: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [detailId, setDetailId] = useState('');
  const [compareRequested, setCompareRequested] = useState(false);

  const revisions = useQuery({
    queryKey: ['engineering-model-revisions', drawingId],
    queryFn: () =>
      api.get<{ revisions: RevisionRow[]; drawing: { id: string; number: string; revision: string } }>(
        `engineering/model-revisions?drawingId=${drawingId}`,
      ),
    enabled: Boolean(drawingId),
  });

  const detail = useQuery({
    queryKey: ['engineering-model-revision', detailId],
    queryFn: () => api.get<RevisionDetail>(`engineering/model-revisions/detail/${detailId}`),
    enabled: Boolean(detailId),
  });

  const compare = useQuery({
    queryKey: ['engineering-model-revision-compare', drawingId, fromId, toId],
    queryFn: () =>
      api.get<CompareResult>(`engineering/model-revisions/compare?drawingId=${drawingId}&a=${fromId}&b=${toId}`),
    enabled: Boolean(compareRequested && drawingId && fromId && toId && fromId !== toId),
  });

  const createRevision = useMutation({
    mutationFn: () =>
      api.post<{ revision: { id: string; code: string; elementCount: number } }>('engineering/model-revisions', {
        drawingId,
        code: code.trim() || undefined,
        description: description.trim() || undefined,
      }),
    onSuccess: (result) => {
      toast.success(`Model revision ${result.revision.code} created`, `${result.revision.elementCount} elements captured in an immutable snapshot.`);
      setCode('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['engineering-model-revisions', drawingId] });
    },
    onError: (error) => toast.error('Could not create revision', errorMessage(error)),
  });

  const rows = revisions.data?.revisions ?? [];
  const latest = rows[0] ?? null;

  if (!drawingId) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Engineering Studio" title="Model Revisions" description="Select a drawing to review its model history." />
        <EmptyState title="No drawing selected" description="Model revisions belong to a drawing and preserve its historical element set." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Engineering Studio · Revisions"
        title={revisions.data ? `Model Revisions — ${revisions.data.drawing.number}` : 'Model Revisions'}
        description="Immutable snapshots of the model element set with an append-only history and element-level comparison."
        actions={
          <>
            <Link
              to={`/engineering?projectId=${new URLSearchParams(window.location.search).get('projectId') ?? ''}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-3 text-[12px] text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Engineering
            </Link>
            <Button variant="primary" onClick={() => createRevision.mutate()} loading={createRevision.isPending}>
              <Plus className="h-3.5 w-3.5" /> Create revision
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Revisions" value={rows.length} hint={latest ? `Latest ${latest.code}` : 'No snapshots yet'} icon={<History className="h-4 w-4" />} />
        <StatCard label="Latest elements" value={latest?.element_count ?? 0} hint={latest ? new Date(latest.created_at).toLocaleString() : '—'} icon={<GitBranch className="h-4 w-4" />} />
        <StatCard
          label="Drawing revision"
          value={revisions.data?.drawing.revision ?? '—'}
          hint="Drawing versions are managed separately in the drawing register"
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          <div className="panel p-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">History</p>
            {revisions.isLoading ? (
              <Spinner label="Loading revisions" />
            ) : revisions.error ? (
              <EmptyState title="Could not load revisions" description={errorMessage(revisions.error)} />
            ) : rows.length === 0 ? (
              <EmptyState
                title="No model revisions yet"
                description="Sync the model, then create a revision to capture the current element set. Revisions are never overwritten."
              />
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[12px]">
                  <thead className="text-[10px] uppercase tracking-wider text-ink-faint">
                    <tr>
                      <th className="px-2 py-1.5">Code</th>
                      <th className="px-2 py-1.5">Description</th>
                      <th className="px-2 py-1.5 text-right">Elements</th>
                      <th className="px-2 py-1.5">Created</th>
                      <th className="px-2 py-1.5">By</th>
                      <th className="px-2 py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} className="border-t border-hairline/60">
                        <td className="px-2 py-1.5">
                          <Badge>{row.code}</Badge>
                        </td>
                        <td className="px-2 py-1.5 text-ink-muted">{row.description ?? '—'}</td>
                        <td className="px-2 py-1.5 text-right text-ink">{row.element_count}</td>
                        <td className="px-2 py-1.5 text-[10px] text-ink-faint">{new Date(row.created_at).toLocaleString()}</td>
                        <td className="px-2 py-1.5 text-[10px] text-ink-faint">{row.created_by_name ?? '—'}</td>
                        <td className="px-2 py-1.5">
                          <Button size="sm" variant="ghost" onClick={() => setDetailId(row.id)}>
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="panel space-y-2 p-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">Compare two revisions</p>
            <div className="flex flex-wrap items-end gap-1.5">
              <Field label="From">
                <Select value={fromId} onChange={(event) => { setFromId(event.target.value); setCompareRequested(false); }} className="h-8 w-[160px] text-[12px]">
                  <option value="">—</option>
                  {rows.map((row) => (
                    <option key={row.id} value={row.id}>{row.code}</option>
                  ))}
                </Select>
              </Field>
              <Field label="To">
                <Select value={toId} onChange={(event) => { setToId(event.target.value); setCompareRequested(false); }} className="h-8 w-[160px] text-[12px]">
                  <option value="">—</option>
                  {rows.map((row) => (
                    <option key={row.id} value={row.id}>{row.code}</option>
                  ))}
                </Select>
              </Field>
              <Button
                variant="secondary"
                onClick={() => setCompareRequested(true)}
                disabled={!fromId || !toId || fromId === toId}
              >
                <GitCompare className="h-3.5 w-3.5" /> Compare
              </Button>
            </div>

            {compareRequested && (compare.isLoading || compare.data) ? (
              compare.isLoading ? (
                <Spinner label="Comparing revisions" />
              ) : (
                <div className="space-y-2">
                  <p className="text-[10px] text-ink-faint">
                    {compare.data?.from.code} → {compare.data?.to.code} · {(compare.data?.added.length ?? 0) + (compare.data?.removed.length ?? 0) + (compare.data?.modified.length ?? 0)} changes ·{' '}
                    {compare.data?.unchanged ?? 0} unchanged
                  </p>
                  <div className="grid gap-2 md:grid-cols-3">
                    {(
                      [
                        ['Added', compare.data?.added ?? [], 'positive'],
                        ['Removed', compare.data?.removed ?? [], 'danger'],
                        ['Modified', compare.data?.modified ?? [], 'warning'],
                      ] as const
                    ).map(([label, list, tone]) => (
                      <div key={label} className="rounded-md border border-hairline/60 p-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] uppercase tracking-wider text-ink-muted">{label}</p>
                          <Badge tone={tone}>{list.length}</Badge>
                        </div>
                        <ul className="mt-1 space-y-0.5 text-[11px] text-ink-muted">
                          {list.length === 0 ? (
                            <li className="text-ink-faint">None</li>
                          ) : (
                            (list as { key: string; name?: string; type?: string; after?: SnapshotElement }[]).slice(0, 40).map((entry) => (
                              <li key={entry.key} className="truncate">
                                {entry.after?.name ?? entry.name ?? entry.key}
                                <span className="text-[9px] text-ink-faint"> {entry.after?.type ?? entry.type ?? ''}</span>
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    ))}
                  </div>
                  {compare.error ? <EmptyState title="Comparison failed" description={errorMessage(compare.error)} /> : null}
                </div>
              )
            ) : (
              <p className="text-[11px] text-ink-faint">Pick two revisions to see added, removed and modified elements.</p>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <div className="panel space-y-2 p-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-muted">Create revision</p>
            <Field label="Code (optional)">
              <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="auto: M1, M2…" className="h-8 text-[12px]" />
            </Field>
            <Field label="Description">
              <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What changed in this model snapshot" className="h-8 text-[12px]" />
            </Field>
            <Button variant="primary" className="w-full" onClick={() => createRevision.mutate()} loading={createRevision.isPending}>
              Snapshot current model
            </Button>
            <p className="text-[10px] leading-relaxed text-ink-faint">
              A revision copies the current element set and its properties into a new record. Existing revisions are never modified, and there is no
              destructive restore.
            </p>
          </div>

          <div className="panel p-3">
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Snapshot detail</p>
              {detailId ? (
                <Button size="sm" variant="ghost" onClick={() => setDetailId('')}>
                  Close
                </Button>
              ) : null}
            </div>
            {!detailId ? (
              <p className="mt-2 text-[11px] text-ink-faint">Select “Inspect” on a revision to read its captured element list.</p>
            ) : detail.isLoading ? (
              <Spinner label="Loading snapshot" />
            ) : detail.error ? (
              <EmptyState title="Could not load snapshot" description={errorMessage(detail.error)} />
            ) : (
              <div className="mt-2 space-y-1.5">
                <p className="text-[12px] font-semibold text-ink">
                  {detail.data?.revision.code} · {(detail.data?.revision.elements ?? []).length} elements
                </p>
                <p className="text-[10px] text-ink-faint">{new Date(detail.data?.revision.created_at ?? Date.now()).toLocaleString()}</p>
                <div className="max-h-[320px] overflow-y-auto scroll-thin">
                  <table className="w-full text-left text-[11px]">
                    <thead className="text-[9px] uppercase tracking-wider text-ink-faint">
                      <tr>
                        <th className="px-1.5 py-1">Name</th>
                        <th className="px-1.5 py-1">Type</th>
                        <th className="px-1.5 py-1">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.data?.revision.elements ?? []).map((element, index) => (
                        <tr key={`${element.id ?? element.source_element_id ?? index}`} className="border-t border-hairline/50">
                          <td className="px-1.5 py-1 text-ink">{element.name ?? '—'}</td>
                          <td className="px-1.5 py-1 text-[9px] uppercase text-ink-faint">{element.type ?? '—'}</td>
                          <td className="px-1.5 py-1 text-ink-muted">{element.status ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
