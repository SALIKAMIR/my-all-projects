import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Plus, Upload } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, dateTime, titleCase } from '@/lib/format';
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
  Textarea,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface DocumentRow {
  id: string;
  title: string;
  category: string;
  description: string | null;
  status: string;
  visibility: string;
  version: number;
  current_version: number;
  file_name: string | null;
  mime: string | null;
  size: number | null;
  owner_name: string | null;
  updated_at: string;
  current_version_id: string | null;
  tags: string[] | string;
}

export function DocumentsPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const list = useQuery({
    queryKey: ['documents', projectId],
    queryFn: () => api.get<{ documents: DocumentRow[] }>(`/api/documents?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const documents = useMemo(
    () =>
      (list.data?.documents ?? []).filter((doc) =>
        search
          ? doc.title.toLowerCase().includes(search.toLowerCase()) ||
            (doc.file_name ?? '').toLowerCase().includes(search.toLowerCase())
          : true,
      ),
    [list.data?.documents, search],
  );

  const open = documents.find((doc) => doc.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Collaboration"
        title="Document Control"
        description="Versioned documents with immutable file history, review status and page-anchored annotations."
        actions={
          has('documents.create') && projectId ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New document
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search documents…" className="max-w-xs" />
      </div>

      {!projectId ? (
        <EmptyState title="Select a project" description="Documents belong to a project and inherit its access rules." />
      ) : list.isLoading ? (
        <Spinner label="Loading documents" />
      ) : (
        <div className="panel overflow-hidden">
          <DataTable<DocumentRow>
            columns={[
              { key: 'title', label: 'Document', render: (row) => (
                <div>
                  <p className="text-ink-soft">{row.title}</p>
                  <p className="text-[10px] text-ink-faint">{row.file_name ?? 'No file uploaded'} · {row.category}</p>
                </div>
              ) },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'current_version', label: 'Ver', align: 'center', render: (row) => `v${row.current_version}` },
              { key: 'visibility', label: 'Visibility', render: (row) => <Badge tone={row.visibility === 'client' ? 'info' : 'neutral'}>{titleCase(row.visibility)}</Badge> },
              { key: 'owner_name', label: 'Owner', render: (row) => row.owner_name ?? '—' },
              { key: 'updated_at', label: 'Updated', render: (row) => date(row.updated_at) },
            ]}
            rows={documents}
            onRowClick={(row) => setOpenId(row.id)}
            empty="No documents yet. Create a document record, then upload its first file."
          />
        </div>
      )}

      <CreateDocumentModal
        open={creating}
        projectId={projectId}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          void queryClient.invalidateQueries({ queryKey: ['documents', projectId] });
          setOpenId(id);
        }}
      />

      {open ? (
        <DocumentDetail
          document={open}
          onClose={() => setOpenId(null)}
          onChanged={() => void queryClient.invalidateQueries({ queryKey: ['documents', projectId] })}
        />
      ) : null}
    </div>
  );
}

function CreateDocumentModal({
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
  const [form, setForm] = useState({ title: '', category: 'general', description: '', visibility: 'internal', tags: '' });
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post<{ document: { id: string } }>('/api/documents', {
        projectId,
        title: form.title,
        category: form.category,
        description: form.description || null,
        visibility: form.visibility,
        tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      }),
    onSuccess: (data) => onCreated(data.document.id),
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New document"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create record</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Title" required>
          <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Category">
            <Input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="method-statement" />
          </Field>
          <Field label="Visibility">
            <Select value={form.visibility} onChange={(event) => setForm({ ...form, visibility: event.target.value })}>
              <option value="internal">Internal</option>
              <option value="client">Client portal</option>
              <option value="public">Public</option>
            </Select>
          </Field>
        </div>
        <Field label="Tags" hint="Comma separated">
          <Input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} />
        </Field>
        <Field label="Description">
          <Textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

interface DocumentDetailData {
  document: DocumentRow & { current_version: number };
  versions?: { id: string; version: number; file_name: string; mime: string; size: number; created_at: string; uploaded_by_name?: string; notes?: string }[];
  annotations?: { id: string; page: number; type: string; text: string | null; color: string; author_name: string | null; created_at: string }[];
}

function DocumentDetail({
  document: doc,
  onClose,
  onChanged,
}: {
  document: DocumentRow;
  onClose: () => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [note, setNote] = useState('');
  const [page, setPage] = useState(1);
  const [activeVersion, setActiveVersion] = useState<string | null>(doc.current_version_id);
  const [uploading, setUploading] = useState(false);

  const detail = useQuery({
    queryKey: ['document', doc.id],
    queryFn: () => api.get<DocumentDetailData>(`/api/documents/${doc.id}`),
  });

  const versions = detail.data?.versions ?? [];
  const currentVersionId = activeVersion ?? versions[0]?.id ?? doc.current_version_id;
  const currentVersion = versions.find((version) => version.id === currentVersionId);

  const annotate = useMutation({
    mutationFn: () =>
      api.post(`/api/documents/${doc.id}/annotations`, {
        versionId: currentVersionId,
        page,
        type: 'note',
        geometry: {},
        text: note,
      }),
    onSuccess: () => {
      setNote('');
      toast.success('Annotation added');
      void detail.refetch();
    },
    onError: (error) => toast.error('Could not add annotation', errorMessage(error)),
  });

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      await api.upload(`/api/documents/${doc.id}/versions`, body);
      toast.success('New version uploaded');
      await detail.refetch();
      onChanged();
    } catch (error) {
      toast.error('Upload failed', errorMessage(error));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Modal open onClose={onClose} title={doc.title} description={`${doc.file_name ?? 'No file'} · version ${doc.current_version}`} size="xl">
      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div className="min-h-[420px] rounded border border-hairline bg-surface-raised">
          {currentVersionId ? (
            currentVersion?.mime === 'application/pdf' || (!currentVersion && doc.mime === 'application/pdf') ? (
              <iframe
                title={`${doc.title} preview`}
                src={`/api/documents/${doc.id}/versions/${currentVersionId}/file`}
                className="h-[520px] w-full rounded"
              />
            ) : (
              <div className="flex h-[520px] flex-col items-center justify-center gap-3 p-6 text-center">
                <FileText className="h-10 w-10 text-ink-faint" />
                <p className="text-sm text-ink-soft">Preview is available for PDF files.</p>
                <a
                  className="text-xs text-amber hover:underline"
                  href={`/api/documents/${doc.id}/versions/${currentVersionId}/file`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Download {currentVersion?.file_name ?? doc.file_name}
                </a>
              </div>
            )
          ) : (
            <div className="flex h-[520px] flex-col items-center justify-center gap-3 text-center">
              <Upload className="h-8 w-8 text-ink-faint" />
              <p className="text-sm text-ink-soft">No file has been uploaded yet.</p>
              <Button variant="primary" size="sm" onClick={() => fileRef.current?.click()} loading={uploading}>
                Upload file
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">Versions</p>
              <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()} loading={uploading}>
                <Upload className="h-3 w-3" /> Upload
              </Button>
            </div>
            <ul className="mt-1 space-y-1">
              {versions.map((version) => (
                <li key={version.id}>
                  <button
                    type="button"
                    onClick={() => setActiveVersion(version.id)}
                    className={`w-full rounded border px-2 py-1 text-left text-[11px] ${
                      version.id === currentVersionId ? 'border-amber/40 bg-amber-soft/40 text-amber' : 'border-hairline text-ink-soft'
                    }`}
                  >
                    <span className="block truncate">v{version.version} · {version.file_name}</span>
                    <span className="text-[10px] text-ink-faint">{dateTime(version.created_at)}</span>
                  </button>
                </li>
              ))}
              {!versions.length ? <li className="text-[11px] text-ink-faint">No versions yet.</li> : null}
            </ul>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </div>

          <div className="border-t border-hairline pt-3">
            <p className="text-[10px] uppercase tracking-wider text-ink-faint">Annotations</p>
            <div className="mt-1 flex items-end gap-1">
              <Input
                type="number"
                min={1}
                value={page}
                onChange={(event) => setPage(Number(event.target.value))}
                className="h-7 w-14 text-xs"
                aria-label="Page number"
              />
              <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note on page…" className="h-7 text-xs" />
              <Button
                size="sm"
                variant="primary"
                disabled={!note.trim() || !currentVersionId}
                loading={annotate.isPending}
                onClick={() => annotate.mutate()}
              >
                Add
              </Button>
            </div>
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto scroll-thin">
              {(detail.data?.annotations ?? []).map((annotation) => (
                <li key={annotation.id} className="rounded border border-hairline p-1.5 text-[11px]">
                  <p className="text-ink-soft">{annotation.text ?? annotation.type}</p>
                  <p className="text-[10px] text-ink-faint">
                    p{annotation.page} · {annotation.author_name ?? '—'} · {date(annotation.created_at)}
                  </p>
                </li>
              ))}
              {!detail.data?.annotations?.length ? <li className="text-[11px] text-ink-faint">No annotations yet.</li> : null}
            </ul>
          </div>
        </div>
      </div>
    </Modal>
  );
}
