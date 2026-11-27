import type { Session, User } from '../types';
import { api } from './api';

export const sessionKey = ['session'] as const;

export function fetchSession(signal?: AbortSignal) {
  return api.get<Session>('/auth/session', undefined, signal);
}

export type LoginInput = { email: string; password: string };
export type RegisterInput = { organizationName: string; name: string; email: string; password: string; currency?: string };

export const profileApi = {
  update: (body: { name?: string; phone?: string | null; jobTitle?: string | null }) =>
    api.patch<{ user: User }>('/auth/profile', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    api.post<{ ok: true }>('/auth/change-password', body),
};
