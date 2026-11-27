import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LayoutGrid, List, MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { PriorityBadge, TaskStatusBadge } from '../design-system/Badge';
import { Button } from '../design-system/Button';
import { FilterBar, FilterSelect, SearchInput } from '../design-system/Filters';
import { Field, Textarea } from '../design-system/Field';
import { ConfirmDialog, Modal } from '../design-system/Modal';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Page } from '../components/Page';
import { TaskFormModal } from '../components/TaskFormModal';
import { useDebounce } from '../hooks/useDebounce';
import { useEventOptions } from '../hooks/useLookups';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { tasksApi, TASK_STATUSES } from '../services/tasks';
import type { Task, TaskStatus } from '../types';
import { formatDate } from '../utils/format';
import { cn } from '../utils/cn';

export default function TasksPage() {
  const { can } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<'board' | 'list'>('board');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [eventId, setEventId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [comment, setComment] = useState('');
  const debounced = useDebounce(search, 300);
  const events = useEventOptions();

  const query = useQuery({
    queryKey: ['tasks', { q: debounced, priority, eventId }],
    queryFn: () => tasksApi.list({ q: debounced, priority: priority || undefined, eventId: eventId || undefined, pageSize: 200 }),
  });

  const detail = useQuery({ queryKey: ['tasks', detailId], queryFn: () => tasksApi.get(detailId!), enabled: Boolean(detailId) });
  const task = detail.data?.task;

  useEffect(() => {
    setComment('');
    setDeleteOpen(false);
  }, [detailId]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['operations'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const move = useMutation({
    mutationFn: (vars: { id: string; status: TaskStatus }) => tasksApi.update(vars.id, { status: vars.status }),
    onSuccess: () => {
      invalidate();
      toast.success('Task moved');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the task'),
  });

  const addComment = useMutation({
    mutationFn: (id: string) => tasksApi.addComment(id, comment.trim()),
    onSuccess: () => {
      setComment('');
      queryClient.invalidateQueries({ queryKey: ['tasks', detailId] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not add the comment'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => tasksApi.remove(id),
    onSuccess: () => {
      toast.success('Task deleted');
      setDetailId(null);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not delete the task'),
  });

  const grouped = useMemo(() => {
    const map = new Map<TaskStatus, Task[]>();
    for (const status of ['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'] as TaskStatus[]) map.set(status, []);
    for (const item of query.data?.items ?? []) map.get(item.status)?.push(item);
    return map;
  }, [query.data]);

  const openTask = (id: string) => setDetailId(id);
  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Deliver"
        title="Tasks & team"
        description="Everything the team owes an event, from first brief to on-site close."
        actions={
          can('tasks.write') ? (
            <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={openNew}>
              New task
            </Button>
          ) : null
        }
      />

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search tasks…" ariaLabel="Search tasks" />
        <FilterSelect
          label="Priority"
          value={priority}
          onChange={setPriority}
          options={[
            { value: '', label: 'All priorities' },
            { value: 'LOW', label: 'Low' },
            { value: 'MEDIUM', label: 'Medium' },
            { value: 'HIGH', label: 'High' },
            { value: 'CRITICAL', label: 'Urgent' },
          ]}
        />
        <FilterSelect label="Event" value={eventId} onChange={setEventId} options={[{ value: '', label: 'All events' }, ...(events.data ?? [])]} />
        <div className="ml-auto flex items-center rounded-lg border border-line bg-elevated p-0.5">
          <button
            type="button"
            onClick={() => setView('board')}
            className={cn('grid h-7 w-7 place-items-center rounded-md transition-colors', view === 'board' ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
            aria-label="Board view"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView('list')}
            className={cn('grid h-7 w-7 place-items-center rounded-md transition-colors', view === 'list' ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
            aria-label="List view"
          >
            <List className="h-3.5 w-3.5" />
          </button>
        </div>
      </FilterBar>

      {query.isLoading ? (
        <LoadingBlock rows={6} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load tasks'} onRetry={() => query.refetch()} />
      ) : (query.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title="No tasks"
          description={search || priority || eventId ? 'No tasks match these filters.' : 'Create the first task to coordinate the team.'}
          action={can('tasks.write') ? <Button onClick={openNew} icon={<Plus className="h-3.5 w-3.5" />}>New task</Button> : null}
        />
      ) : view === 'board' ? (
        <div className="grid gap-4 lg:grid-cols-4">
          {TASK_STATUSES.map((column) => {
            const items = grouped.get(column.value) ?? [];
            return (
              <div key={column.value} className="rounded-xl border border-line bg-[#faf8f5] p-2.5">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{column.label}</span>
                  <span className="text-[10.5px] tabular-nums text-faint">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openTask(item.id)}
                      className="w-full rounded-lg border border-line bg-elevated px-3 py-2.5 text-left shadow-card transition-all hover:-translate-y-px hover:border-line-strong"
                    >
                      <p className="text-[12.5px] leading-snug text-ink">{item.title}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <PriorityBadge priority={item.priority} />
                        {item.dueAt ? <span className="text-[10.5px] text-faint">{formatDate(item.dueAt, 'short')}</span> : null}
                      </div>
                      <p className="mt-1.5 truncate text-[10.5px] text-faint">
                        {item.assignee?.name ?? 'Unassigned'}
                        {item.event ? ` · ${item.event.code}` : ''}
                      </p>
                    </button>
                  ))}
                  {items.length === 0 ? <p className="py-4 text-center text-[11px] text-faint">Nothing here.</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {(query.data?.items ?? []).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openTask(item.id)}
              className="flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-elevated px-4 py-3 text-left transition-colors hover:bg-surface"
            >
              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-[12.5px]', item.status === 'COMPLETED' ? 'text-faint line-through' : 'text-ink')}>{item.title}</p>
                <p className="mt-0.5 truncate text-[11px] text-faint">
                  {item.assignee?.name ?? 'Unassigned'}
                  {item.event ? ` · ${item.event.title}` : ''}
                  {item.dueAt ? ` · due ${formatDate(item.dueAt, 'short')}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <PriorityBadge priority={item.priority} />
                <TaskStatusBadge status={item.status} />
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        size="lg"
        title={task?.title ?? 'Task'}
        description={task?.event ? `${task.event.code} · ${task.event.title}` : 'Standalone task'}
        footer={
          task ? (
            <div className="flex w-full items-center justify-between">
              {can('tasks.write') ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setDeleteOpen(true)}
                >
                  Delete
                </Button>
              ) : <span />}
              {can('tasks.write') ? (
                <Button size="sm" variant="secondary" onClick={() => { setEditing(task); setFormOpen(true); }}>
                  Edit task
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {detail.isLoading ? (
          <LoadingBlock rows={4} />
        ) : !task ? (
          <ErrorState message="Task could not be loaded" onRetry={() => detail.refetch()} />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {task.dueAt ? <span className="text-[11px] text-faint">Due {formatDate(task.dueAt)}</span> : null}
              <span className="text-[11px] text-faint">· {task.assignee?.name ?? 'Unassigned'}</span>
            </div>

            {can('tasks.write') ? (
              <div className="flex flex-wrap gap-1.5">
                {TASK_STATUSES.filter((status) => status.value !== task.status).map((status) => (
                  <Button key={status.value} size="sm" variant="secondary" loading={move.isPending && move.variables?.status === status.value} onClick={() => move.mutate({ id: task.id, status: status.value })}>
                    Move to {status.label}
                  </Button>
                ))}
              </div>
            ) : null}

            {task.description ? (
              <p className="whitespace-pre-line rounded-lg bg-surface px-3.5 py-3 text-[12.5px] leading-relaxed text-muted">{task.description}</p>
            ) : null}

            <div>
              <p className="eyebrow mb-2 flex items-center gap-1.5">
                <MessageSquare className="h-3 w-3" /> Discussion
              </p>
              <div className="space-y-3">
                {(task.comments ?? []).length === 0 ? <p className="text-[11.5px] text-faint">No comments yet.</p> : null}
                {(task.comments ?? []).map((item) => (
                  <div key={item.id} className="rounded-lg border border-line px-3 py-2.5">
                    <div className="flex items-center justify-between text-[10.5px] text-faint">
                      <span className="font-medium text-muted">{item.user.name}</span>
                      <span>{formatDate(item.createdAt, 'short')}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[12px] text-ink">{item.body}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-end gap-2">
                <Field className="flex-1">
                  <Textarea rows={2} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add an update for the team…" />
                </Field>
                <Button
                  size="sm"
                  loading={addComment.isPending}
                  disabled={comment.trim().length < 1}
                  onClick={() => addComment.mutate(task.id)}
                  icon={<Send className="h-3.5 w-3.5" />}
                >
                  Post
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <TaskFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        task={editing}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => task && remove.mutate(task.id)}
        loading={remove.isPending}
        title="Delete this task?"
        description="Comments and status history for this task are removed permanently."
        confirmLabel="Delete task"
        tone="danger"
      />
    </Page>
  );
}
