import type { Booking, BookingStatus, Paginated } from '../types';
import { api } from './api';

export type BookingInput = {
  venueId: string;
  clientId: string;
  eventId?: string | null;
  startAt: string;
  endAt: string;
  guestCount: number;
  amount: number;
  status: BookingStatus;
  notes?: string | null;
};

export type BookingDetail = Booking & {
  documents?: import('../types').DocumentRecord[];
  payments: import('../types').Payment[];
};

export type ConflictInfo = {
  id: string;
  reference: string;
  startAt: string;
  endAt: string;
  venueId: string;
};

export const bookingsApi = {
  list: (params: { q?: string; status?: string; venueId?: string; clientId?: string; from?: string; to?: string; page?: number; pageSize?: number }) =>
    api.get<Paginated<Booking>>('/bookings', params),
  get: (id: string) => api.get<{ booking: BookingDetail }>(`/bookings/${id}`),
  create: (body: BookingInput) => api.post<{ booking: Booking }>('/bookings', body),
  update: (id: string, body: Partial<BookingInput>) => api.patch<{ booking: Booking }>(`/bookings/${id}`, body),
  transition: (id: string, body: { status: BookingStatus; reason?: string }) =>
    api.post<{ booking: Booking }>(`/bookings/${id}/transition`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/bookings/${id}`),
  availability: (params: { venueId: string; startAt: string; endAt: string; status?: string; excludeId?: string }) =>
    api.get<{ available: boolean; conflicts: ConflictInfo[] }>('/bookings/availability', params),
};

export const BOOKING_STATUSES: BookingStatus[] = ['INQUIRY', 'TENTATIVE', 'PENDING_APPROVAL', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];
