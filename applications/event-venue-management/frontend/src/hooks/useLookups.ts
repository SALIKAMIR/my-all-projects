import { useQuery } from '@tanstack/react-query';
import { clientsApi } from '../services/clients';
import { eventsApi } from '../services/events';
import { teamApi } from '../services/team';
import { venuesApi } from '../services/venues';
import { vendorsApi } from '../services/vendors';

/** Small, cache-friendly option lists used by selects across modules. */
export function useVenueOptions(enabled = true) {
  return useQuery({
    queryKey: ['venues', 'options'],
    queryFn: () => venuesApi.list({ pageSize: 100 }),
    select: (data) => data.items.map((venue) => ({ value: venue.id, label: venue.name, status: venue.status })),
    enabled,
    staleTime: 60_000,
  });
}

export function useClientOptions(enabled = true) {
  return useQuery({
    queryKey: ['clients', 'options'],
    queryFn: () => clientsApi.list({ pageSize: 100 }),
    select: (data) => data.items.map((client) => ({ value: client.id, label: client.company ? `${client.name} · ${client.company}` : client.name })),
    enabled,
    staleTime: 60_000,
  });
}

export function useEventOptions(enabled = true) {
  return useQuery({
    queryKey: ['events', 'options'],
    queryFn: () => eventsApi.list({ pageSize: 100, sort: 'startAt:desc' }),
    select: (data) => data.items.map((event) => ({ value: event.id, label: `${event.code} · ${event.title}` })),
    enabled,
    staleTime: 30_000,
  });
}

export function useVendorOptions(enabled = true) {
  return useQuery({
    queryKey: ['vendors', 'options'],
    queryFn: () => vendorsApi.list({ pageSize: 100, status: 'ACTIVE' }),
    select: (data) => data.items.map((vendor) => ({ value: vendor.id, label: `${vendor.name} · ${vendor.category}` })),
    enabled,
    staleTime: 60_000,
  });
}

export function useTeamOptions(enabled = true) {
  return useQuery({
    queryKey: ['team', 'options'],
    queryFn: () => teamApi.list(),
    select: (data) =>
      data.items
        .filter((member) => member.status === 'ACTIVE')
        .map((member) => ({ value: member.userId, label: member.user.name })),
    enabled,
    staleTime: 60_000,
  });
}
