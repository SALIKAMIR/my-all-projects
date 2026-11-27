import type { DocumentRecord, Paginated } from '../types';
import { api } from './api';

export type DocumentEntity = 'EVENT' | 'VENUE' | 'CLIENT' | 'VENDOR' | 'BOOKING' | 'INVOICE' | 'ORGANIZATION';

export const documentsApi = {
  list: (params: { q?: string; category?: string; entityType?: string; entityId?: string; page?: number; pageSize?: number }) =>
    api.get<Paginated<DocumentRecord>>('/documents', params),
  upload: (file: File, meta: { entityType: DocumentEntity; entityId?: string; category: string; name?: string }) => {
    const form = new FormData();
    form.append('file', file);
    form.append('entityType', meta.entityType);
    if (meta.entityId) form.append('entityId', meta.entityId);
    form.append('category', meta.category);
    if (meta.name) form.append('name', meta.name);
    return api.upload<{ document: DocumentRecord }>('/documents', form);
  },
  remove: (id: string) => api.delete<{ ok: true }>(`/documents/${id}`),
  fileUrl: (id: string, download?: boolean) => `/api/documents/${id}${download ? '?download=1' : ''}`,
};

export const DOCUMENT_CATEGORIES = ['CONTRACT', 'INVOICE', 'RECEIPT', 'PROPOSAL', 'FLOOR_PLAN', 'PERMIT', 'IMAGE', 'OTHER'];
