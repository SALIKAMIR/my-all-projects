import type { EventRecord, Paginated, TimelineItem } from '../types';
import { api } from './api';

export type EventListParams = {
  q?: string;
  status?: string;
  priority?: string;
  venueId?: string;
  clientId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
};

export type EventInput = {
  title: string;
  description?: string | null;
  category: string;
  status: EventRecord['status'];
  priority: EventRecord['priority'];
  startAt: string;
  endAt: string;
  setupAt?: string | null;
  expectedGuests: number;
  budget: number;
  venueId?: string | null;
  clientId?: string | null;
  managerId?: string | null;
  packageId?: string | null;
  notes?: string | null;
};

export type EventDetail = EventRecord & {
  expenses: { id: string; amount: string | number; description: string; incurredAt: string }[];
  documents: import('../types').DocumentRecord[];
};

export const eventsApi = {
  list: (params: EventListParams) => api.get<Paginated<EventRecord>>('/events', params as Record<string, string | number>),
  get: (id: string) => api.get<{ event: EventDetail }>(`/events/${id}`),
  create: (body: EventInput) => api.post<{ event: EventRecord }>('/events', body),
  update: (id: string, body: Partial<EventInput>) => api.patch<{ event: EventRecord }>(`/events/${id}`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/events/${id}`),
  duplicate: (id: string) => api.post<{ event: EventRecord }>(`/events/${id}/duplicate`),
  addTimeline: (id: string, body: { title: string; kind: string; startAt: string; endAt?: string | null; location?: string | null; notes?: string | null }) =>
    api.post<{ item: TimelineItem }>(`/events/${id}/timeline`, body),
  removeTimeline: (id: string, itemId: string) => api.delete<{ ok: true }>(`/events/${id}/timeline/${itemId}`),
};

export const EVENT_CATEGORIES = ['Corporate', 'Wedding', 'Conference', 'Gala', 'Exhibition', 'Private', 'Launch', 'Festival'];
