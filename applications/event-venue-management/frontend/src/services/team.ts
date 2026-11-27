import type { Role, TeamMember } from '../types';
import { api } from './api';

export const teamApi = {
  list: () => api.get<{ items: TeamMember[]; total: number }>('/team'),
  roles: () => api.get<{ roles: { role: Role; permissions: string[] }[] }>('/team/roles'),
  invite: (body: { name: string; email: string; jobTitle?: string; role: Exclude<Role, 'OWNER'> }) =>
    api.post<{ member: { userId: string; name: string; email: string; role: Role }; temporaryPassword: string | null; inviteEmailSent: boolean }>(
      '/team',
      body,
    ),
  update: (userId: string, body: { role?: Role; status?: string; name?: string; jobTitle?: string | null }) =>
    api.patch<{ member: TeamMember }>(`/team/${userId}`, body),
  remove: (userId: string) => api.delete<{ ok: true }>(`/team/${userId}`),
};

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Administrator',
  EVENT_MANAGER: 'Event Manager',
  VENUE_MANAGER: 'Venue Manager',
  FINANCE_MANAGER: 'Finance Manager',
  OPERATIONS_STAFF: 'Operations Staff',
  VIEWER: 'Viewer',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  OWNER: 'Full control of the workspace, billing and every module.',
  ADMIN: 'Manage operations, people and settings across the organization.',
  EVENT_MANAGER: 'Plan events end to end, including bookings, tasks and vendors.',
  VENUE_MANAGER: 'Own venue inventory, availability and site readiness.',
  FINANCE_MANAGER: 'Record payments, expenses and invoices; read-only elsewhere.',
  OPERATIONS_STAFF: 'Execute assigned tasks, schedules and event-day checklists.',
  VIEWER: 'Read-only access to the operational picture.',
};
