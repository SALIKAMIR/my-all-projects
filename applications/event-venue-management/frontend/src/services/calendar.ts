import type { Booking, EventRecord, Task, TimelineItem } from '../types';
import { api } from './api';

export type CalendarFeed = {
  from: string;
  to: string;
  events: (EventRecord & { venue?: { id: string; name: string } | null; client?: { name: string } | null })[];
  bookings: (Booking & { venue?: { id: string; name: string } | null; client?: { name: string } | null })[];
  blocks: TimelineItem[];
  tasks: (Task & { event?: { id: string; title: string } | null; assignee?: { name: string } | null })[];
};

export const calendarApi = {
  get: (params: { from: string; to: string; venueId?: string; status?: string }) => api.get<CalendarFeed>('/schedules', params),
};

export type OperationsEvent = EventRecord & {
  readiness: number;
  tasks: Task[];
  staff: { id: string; role: string; notes?: string | null; user: { id: string; name: string; jobTitle?: string | null } }[];
  vendors: {
    id: string;
    service?: string | null;
    amount: string | number;
    status: string;
    vendor: { id: string; name: string; category: string };
  }[];
  timeline: TimelineItem[];
};

export const operationsApi = {
  overview: () => api.get<{ items: OperationsEvent[]; total: number }>('/operations/overview'),
  assignStaff: (eventId: string, body: { userId: string; role: string; notes?: string | null }) =>
    api.post(`/operations/${eventId}/staff`, body),
  removeStaff: (eventId: string, assignmentId: string) => api.delete(`/operations/${eventId}/staff/${assignmentId}`),
  assignVendor: (eventId: string, body: { vendorId: string; service?: string | null; amount: number; status?: string }) =>
    api.post(`/operations/${eventId}/vendors`, body),
  removeVendor: (eventId: string, assignmentId: string) => api.delete(`/operations/${eventId}/vendors/${assignmentId}`),
};
