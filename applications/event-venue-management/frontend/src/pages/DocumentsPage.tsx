import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { Badge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { ConfirmDialog } from '../design-system/Modal';
import { FilterBar, FilterSelect, SearchInput } from '../design-system/Filters';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Pagination, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { DocumentUploadDialog, fileSize } from '../components/Documents';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { DOCUMENT_CATEGORIES, documentsApi } from '../services/documents';
import type { DocumentRecord } from '../types';
import { formatDate, titleCase } from '../utils/format';

const ENTITY_TYPES = ['EVENT', 'VENUE', 'CLIENT', 'VENDOR', 'BOOKING', 'INVOICE', 'ORGANIZATION'];

export default function DocumentsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const debounced = useDebounce(search, 300);

  const query = useQuery({
    queryKey: ['documents', { q: debounced, category, entityType, page }],
    queryFn: () => documentsApi.list({ q: debounced, category: category || undefined, entityType: entityType || undefined, page, pageSize: 15 }),
  });

  useEffect(() => setPage(1), [debounced, category, entityType]);

  const remove = useMutation({
    mutationFn: (id: string) => documentsApi.remove(id),
    onSuccess: () => {
      toast.success('Document deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not delete the document'),
  });

  const hasFilters = Boolean(search || category || entityType);

  return (
    <Page>
      <PageHeader
        eyebrow="Library"
        title="Documents"
        description="Contracts, permits, floor plans and receipts — attached to the records they belong to."
        actions={
          can('documents.write') ? (
            <Button variant="primary" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => setUploadOpen(true)}>
              Upload document
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search document or file name…" ariaLabel="Search documents" />
        <FilterSelect
          label="Category"
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: 'All categories' }, ...DOCUMENT_CATEGORIES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
        <FilterSelect
          label="Attached to"
          value={entityType}
          onChange={setEntityType}
          options={[{ value: '', label: 'Any record' }, ...ENTITY_TYPES.map((item) => ({ value: item, label: titleCase(item) }))]}
        />
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={7} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load documents'} onRetry={() => query.refetch()} />
      ) : query.data && query.data.items.length > 0 ? (
        <TableShell footer={<Pagination page={page} pageSize={15} total={query.data.total} onPageChange={setPage} label="documents" />}>
          <THead>
            <tr>
              <TH>Document</TH>
              <TH>Category</TH>
              <TH>Attached to</TH>
              <TH>Size</TH>
              <TH>Uploaded</TH>
              <TH>By</TH>
              <TH className="text-right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {query.data.items.map((doc) => (
              <TR key={doc.id}>
                <TD>
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-subtle text-faint">
                      <FileText className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <a href={documentsApi.fileUrl(doc.id)} target="_blank" rel="noreferrer" className="block max-w-[280px] truncate font-medium text-ink hover:underline">
                        {doc.name}
                      </a>
                      <p className="max-w-[280px] truncate text-[11px] text-faint">{doc.originalName}</p>
                    </div>
                  </div>
                </TD>
                <TD>
                  <Badge tone="outline">{titleCase(doc.category)}</Badge>
                </TD>
                <TD className="text-[12px] text-muted">{titleCase(doc.entityType)}</TD>
                <TD className="text-[12px] tabular-nums text-muted">{fileSize(doc.size)}</TD>
                <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(doc.createdAt, 'short')}</TD>
                <TD className="text-[12px] text-muted">{doc.uploadedBy?.name ?? '—'}</TD>
                <TD>
                  <div className="flex items-center justify-end gap-1">
                    <a
                      href={documentsApi.fileUrl(doc.id, true)}
                      className="grid h-7 w-7 place-items-center rounded-md text-faint transition-colors hover:bg-subtle hover:text-ink"
                      aria-label={`Download ${doc.name}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </a>
                    {can('documents.write') ? (
                      <Button size="sm" variant="ghost" aria-label={`Delete ${doc.name}`} onClick={() => setDeleteTarget(doc)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </TableShell>
      ) : (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title={hasFilters ? 'No documents match these filters' : 'No documents yet'}
          description={hasFilters ? 'Try another category or record type.' : 'Upload contracts and plans here, or attach them directly to an event, venue or client.'}
          action={
            can('documents.write') ? (
              <Button onClick={() => setUploadOpen(true)} icon={<Upload className="h-3.5 w-3.5" />}>
                Upload document
              </Button>
            ) : null
          }
        />
      )}

      <DocumentUploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} entityType="ORGANIZATION" />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
        loading={remove.isPending}
        title={`Delete ${deleteTarget?.name ?? 'this document'}?`}
        description="The file is removed from storage and cannot be recovered."
        confirmLabel="Delete document"
        tone="danger"
      />
    </Page>
  );
}
