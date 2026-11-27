import type { Booking, Client, DocumentRecord, EventRecord, Invoice, Payment } from '../types';
import { api } from './api';

export type ClientInput = {
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  category: string;
  addressLine?: string | null;
  city?: string | null;
  country?: string | null;
  website?: string | null;
  notes?: string | null;
};

export type FollowUp = { id: string; note: string; dueAt: string; doneAt: string | null };

export type ClientDetail = Omit<Client, 'events'> & {
  events: EventRecord[];
  bookings: (Booking & { venue?: { name: string } | null })[];
  invoices: Invoice[];
  followUps: FollowUp[];
  documents: DocumentRecord[];
};

export const clientsApi = {
  list: (params: { q?: string; category?: string; page?: number; pageSize?: number }) =>
    api.get<{ items: Client[]; total: number; page: number; pageSize: number }>('/clients', params),
  get: (id: string) =>
    api.get<{ client: ClientDetail; payments: Payment[]; stats: { totalBusiness: number; collected: number; events: number; bookings: number } }>(
      `/clients/${id}`,
    ),
  create: (body: ClientInput) => api.post<{ client: Client }>('/clients', body),
  update: (id: string, body: Partial<ClientInput>) => api.patch<{ client: Client }>(`/clients/${id}`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/clients/${id}`),
  addFollowUp: (id: string, body: { note: string; dueAt: string }) => api.post<{ followUp: FollowUp }>(`/clients/${id}/follow-ups`, body),
  completeFollowUp: (id: string, followUpId: string) =>
    api.patch<{ followUp: FollowUp }>(`/clients/${id}/follow-ups/${followUpId}`, {}),
};

export const CLIENT_CATEGORIES = ['CORPORATE', 'WEDDING', 'PRIVATE', 'PUBLIC_SECTOR', 'NON_PROFIT', 'OTHER'];
