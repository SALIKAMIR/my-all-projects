import type { DocumentRecord, EventRecord, Venue } from '../types';
import { api } from './api';

export type VenueInput = {
  name: string;
  venueType: string;
  description?: string | null;
  addressLine?: string | null;
  city?: string | null;
  country?: string | null;
  capacity: number;
  indoorOutdoor: string;
  pricePerDay: number;
  status: string;
  maintenanceNote?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  imageUrl?: string | null;
  facilities: string[];
  amenities: string[];
  notes?: string | null;
};

export type VenueDetail = Venue & {
  bookings: {
    id: string;
    reference: string;
    startAt: string;
    endAt: string;
    status: string;
    amount: string | number;
    guestCount: number;
    client?: { id: string; name: string } | null;
    event?: { id: string; title: string } | null;
  }[];
  events: Pick<EventRecord, 'id' | 'code' | 'title' | 'startAt' | 'endAt' | 'status' | 'expectedGuests'>[];
  documents: DocumentRecord[];
};

export type VenueAvailability = {
  venue: { id: string; name: string; capacity: number; status: string };
  bookings: { id: string; reference: string; startAt: string; endAt: string; status: string; guestCount: number }[];
  events: { id: string; code: string; title: string; startAt: string; endAt: string; status: string }[];
};

export const venuesApi = {
  list: (params: { q?: string; status?: string; venueType?: string; minCapacity?: number; page?: number; pageSize?: number }) =>
    api.get<{ items: Venue[]; total: number; page: number; pageSize: number }>('/venues', params),
  get: (id: string) =>
    api.get<{ venue: VenueDetail; stats: { utilizationPercent: number; revenue: number; bookings: number } }>(`/venues/${id}`),
  create: (body: VenueInput) => api.post<{ venue: Venue }>('/venues', body),
  update: (id: string, body: Partial<VenueInput>) => api.patch<{ venue: Venue }>(`/venues/${id}`, body),
  archive: (id: string) => api.delete<{ ok: true }>(`/venues/${id}`),
  availability: (id: string, from: string, to: string) =>
    api.get<VenueAvailability>(`/venues/${id}/availability`, { from, to }),
};

export const VENUE_TYPES = [
  'BALLROOM',
  'CONFERENCE_HALL',
  'BANQUET_HALL',
  'OUTDOOR_GARDEN',
  'ROOFTOP',
  'HOTEL',
  'GALLERY',
  'WAREHOUSE',
  'STUDIO',
  'OTHER',
];
