import type { Paginated, Task, TaskComment, TaskStatus } from '../types';
import { api } from './api';

export type TaskInput = {
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: string;
  dueAt?: string | null;
  assigneeId?: string | null;
  eventId?: string | null;
};

export const tasksApi = {
  list: (params: { q?: string; status?: string; priority?: string; eventId?: string; assigneeId?: string; overdue?: string; page?: number; pageSize?: number }) =>
    api.get<Paginated<Task>>('/tasks', params),
  get: (id: string) => api.get<{ task: Task & { comments: TaskComment[] } }>(`/tasks/${id}`),
  create: (body: TaskInput) => api.post<{ task: Task }>('/tasks', body),
  update: (id: string, body: Partial<TaskInput>) => api.patch<{ task: Task }>(`/tasks/${id}`, body),
  remove: (id: string) => api.delete<{ ok: true }>(`/tasks/${id}`),
  comments: (id: string) => api.get<{ comments: TaskComment[] }>(`/tasks/${id}/comments`),
  addComment: (id: string, body: string) => api.post<{ comment: TaskComment }>(`/tasks/${id}/comments`, { body }),
};

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'TODO', label: 'To Do' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'REVIEW', label: 'Review' },
  { value: 'COMPLETED', label: 'Completed' },
];
