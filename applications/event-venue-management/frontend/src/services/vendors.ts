import type { DocumentRecord, Expense, Vendor } from '../types';
import { api } from './api';

export type VendorInput = {
  name: string;
  category: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  addressLine?: string | null;
  city?: string | null;
  pricingNotes?: string | null;
  rating: number;
  status: string;
  services: string[];
  notes?: string | null;
};

export type VendorDetail = Vendor & {
  assignments: {
    id: string;
    service?: string | null;
    amount: string | number;
    status: string;
    event: { id: string; code: string; title: string; startAt: string; status: string };
  }[];
  expenses: (Expense & { event?: { title: string } | null })[];
  documents: DocumentRecord[];
};

export const vendorsApi = {
  list: (params: { q?: string; category?: string; status?: string; page?: number; pageSize?: number }) =>
    api.get<{ items: Vendor[]; total: number; page: number; pageSize: number }>('/vendors', params),
  get: (id: string) => api.get<{ vendor: VendorDetail; stats: { assignedEvents: number; totalSpend: number } }>(`/vendors/${id}`),
  create: (body: VendorInput) => api.post<{ vendor: Vendor }>('/vendors', body),
  update: (id: string, body: Partial<VendorInput>) => api.patch<{ vendor: Vendor }>(`/vendors/${id}`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/vendors/${id}`),
};

export const VENDOR_CATEGORIES = [
  'CATERING',
  'PHOTOGRAPHY',
  'VIDEOGRAPHY',
  'DECORATION',
  'LIGHTING',
  'SOUND',
  'ENTERTAINMENT',
  'SECURITY',
  'TRANSPORTATION',
  'FURNITURE',
  'FLORIST',
  'OTHER',
];
