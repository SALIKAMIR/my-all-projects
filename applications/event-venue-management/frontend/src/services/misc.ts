import type { ActivityRecord, NotificationRecord, Organization, Paginated } from '../types';
import { API_BASE, api } from './api';

export type NotificationList = Paginated<NotificationRecord> & { unreadCount: number };

export const notificationsApi = {
  list: (params?: { page?: number; pageSize?: number; unread?: boolean }) =>
    api.get<NotificationList>('/notifications', { page: params?.page, pageSize: params?.pageSize, unread: params?.unread ? 'true' : undefined }),
  markRead: (id: string) => api.post<{ ok: true }>(`/notifications/${id}/read`),
  markAllRead: () => api.post<{ ok: true }>('/notifications/read-all'),
  remove: (id: string) => api.delete<{ ok: true }>(`/notifications/${id}`),
};

export type AuditLogList = Paginated<ActivityRecord & { action: string }>;

export type NotificationPreferences = {
  bookingEmails: boolean;
  taskEmails: boolean;
  paymentEmails: boolean;
  digestEmails: boolean;
  inAppEnabled: boolean;
};

export const organizationApi = {
  get: () =>
    api.get<{
      organization: Organization;
      memberCount: number;
      preferences: NotificationPreferences | null;
      role: { key: string; label: string; description: string; permissions: string[] };
    }>('/organization'),
  update: (body: unknown) => api.patch<{ organization: Organization }>('/organization', body),
  getPreferences: () => api.get<{ preferences: NotificationPreferences }>('/organization/preferences'),
  updatePreferences: (body: Partial<NotificationPreferences>) =>
    api.patch<{ preferences: NotificationPreferences }>('/organization/preferences', body),
  auditLogs: (params: { page?: number; pageSize?: number; entityType?: string; action?: string }) =>
    api.get<{ items: ActivityRecord[]; total: number; page: number; pageSize: number }>('/organization/audit-logs', params),
  /** Organization-scoped JSON export for owners and administrators. */
  exportUrl: () => `${API_BASE}/organization/export`,
};
