import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { Button } from '../design-system/Button';
import { Field, Input, Select } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { DOCUMENT_CATEGORIES, documentsApi, type DocumentEntity } from '../services/documents';
import type { DocumentRecord } from '../types';
import { formatDate, titleCase } from '../utils/format';

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentUploadDialog({
  open,
  onClose,
  entityType = 'ORGANIZATION',
  entityId,
}: {
  open: boolean;
  onClose: () => void;
  entityType?: DocumentEntity;
  entityId?: string;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState('CONTRACT');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new ApiError(400, 'Choose a file to upload.');
      if (entityType !== 'ORGANIZATION' && !entityId) throw new ApiError(400, 'This document needs a linked record.');
      return documentsApi.upload(file, { entityType, entityId, category, name: name.trim() || undefined });
    },
    onSuccess: () => {
      toast.success('Document uploaded');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setFile(null);
      setName('');
      setError(null);
      if (inputRef.current) inputRef.current.value = '';
      onClose();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Upload failed'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload document"
      description="PDF, image, text, Word, Excel or ZIP files are accepted."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => upload.mutate()} loading={upload.isPending} icon={<Upload className="h-3.5 w-3.5" />}>
            Upload
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="File" required>
          <input
            ref={inputRef}
            type="file"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full rounded-[10px] border border-line bg-elevated px-3 py-2.5 text-[12.5px] text-muted file:mr-3 file:rounded-md file:border-0 file:bg-subtle file:px-2.5 file:py-1.5 file:text-[11.5px] file:font-medium file:text-ink"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <Select value={category} onChange={(event) => setCategory(event.target.value)}>
              {DOCUMENT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Display name" hint="Optional — defaults to the file name.">
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Signed contract" />
          </Field>
        </div>
        {entityType !== 'ORGANIZATION' ? (
          <p className="rounded-lg bg-subtle px-3 py-2 text-[11.5px] text-muted">
            Linked to this {entityType.toLowerCase()} record only.
          </p>
        ) : null}
        {error ? <p className="text-[12px] text-[#93483d]">{error}</p> : null}
      </div>
    </Modal>
  );
}

export function DocumentList({ documents, onDelete }: { documents: DocumentRecord[]; onDelete?: (id: string) => void }) {
  if (documents.length === 0) {
    return <p className="px-1 py-6 text-center text-[12.5px] text-faint">No documents yet.</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {documents.map((doc) => (
        <li key={doc.id} className="flex items-center gap-3 py-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-subtle text-faint">
            <FileText className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-ink">{doc.name}</p>
            <p className="text-[11px] text-faint">
              {titleCase(doc.category)} · {fileSize(doc.size)} · {formatDate(doc.createdAt, 'short')}
            </p>
          </div>
          <a
            href={documentsApi.fileUrl(doc.id)}
            target="_blank"
            rel="noreferrer"
            className="grid h-7 w-7 place-items-center rounded-md text-faint transition-colors hover:bg-subtle hover:text-ink"
            aria-label={`Open ${doc.name}`}
          >
            <Download className="h-3.5 w-3.5" />
          </a>
          {onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(doc.id)}
              className="grid h-7 w-7 place-items-center rounded-md text-faint transition-colors hover:bg-subtle hover:text-[#93483d]"
              aria-label={`Delete ${doc.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Documents attached to a single record (event, venue, client…). */
export function EntityDocuments({ entityType, entityId }: { entityType: DocumentEntity; entityId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  const query = useQuery({
    queryKey: ['documents', entityType, entityId],
    queryFn: () => documentsApi.list({ entityType, entityId, pageSize: 50 }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => {
      toast.success('Document deleted');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not delete the document'),
  });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[12px] text-muted">{query.data ? `${query.data.total} file${query.data.total === 1 ? '' : 's'}` : 'Files'}</p>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)} icon={<Upload className="h-3 w-3" />}>
          Upload
        </Button>
      </div>
      {query.isLoading ? (
        <LoadingBlock rows={3} />
      ) : query.isError ? (
        <ErrorState message="Could not load documents" onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <DocumentList documents={query.data.items} onDelete={(id) => remove.mutate(id)} />
      ) : (
        <EmptyState compact icon={<FileText className="h-4 w-4" />} title="No documents" description="Contracts, permits and floor plans attached to this record appear here." />
      )}
      <DocumentUploadDialog open={open} onClose={() => setOpen(false)} entityType={entityType} entityId={entityId} />
    </div>
  );
}
