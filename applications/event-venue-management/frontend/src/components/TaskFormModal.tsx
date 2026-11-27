import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../design-system/Button';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { InlineNotice } from '../design-system/States';
import { useEventOptions, useTeamOptions } from '../hooks/useLookups';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { tasksApi, type TaskInput } from '../services/tasks';
import type { Task, TaskStatus } from '../types';
import { titleCase } from '../utils/format';

const schema = z.object({
  title: z.string().trim().min(3, 'Give the task a clear title').max(160),
  description: z.string().max(4000).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  dueAt: z.string().optional(),
  assigneeId: z.string().optional(),
  eventId: z.string().optional(),
});
type Values = z.infer<typeof schema>;

export function TaskFormModal({
  open,
  onClose,
  task,
  defaultEventId,
  defaultStatus,
}: {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultEventId?: string | null;
  defaultStatus?: TaskStatus;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const editing = Boolean(task);
  const events = useEventOptions(open);
  const team = useTeamOptions(open);

  const defaults: Values = {
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: (task?.status as TaskStatus) ?? defaultStatus ?? 'TODO',
    priority: (task?.priority as Values['priority']) ?? 'MEDIUM',
    dueAt: task?.dueAt ? task.dueAt.slice(0, 10) : '',
    assigneeId: task?.assigneeId ?? '',
    eventId: task?.eventId ?? defaultEventId ?? '',
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });

  useEffect(() => {
    if (open) reset(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task, defaultEventId, reset]);

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: TaskInput = {
        title: values.title.trim(),
        description: values.description?.trim() || null,
        status: values.status,
        priority: values.priority,
        dueAt: values.dueAt ? new Date(`${values.dueAt}T17:00:00`).toISOString() : null,
        assigneeId: values.assigneeId || null,
        eventId: values.eventId || null,
      };
      return editing && task ? tasksApi.update(task.id, payload) : tasksApi.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Task updated' : 'Task created');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['operations'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the task'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit task' : 'New task'}
      description="Tasks keep the production moving — assign an owner and a due date."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the task.'}</InlineNotice>
        ) : null}
        <Field label="Task" error={errors.title?.message} required>
          <Input placeholder="Confirm final seating plan with venue" {...register('title')} aria-invalid={!!errors.title} />
        </Field>
        <Field label="Notes">
          <Textarea rows={3} {...register('description')} />
        </Field>
        <FormGrid columns={3}>
          <Field label="Status">
            <Select {...register('status')}>
              {(['TODO', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'] as TaskStatus[]).map((status) => (
                <option key={status} value={status}>
                  {titleCase(status)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select {...register('priority')}>
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((priority) => (
                <option key={priority} value={priority}>
                  {titleCase(priority)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date">
            <Input type="date" {...register('dueAt')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Assignee">
            <Select {...register('assigneeId')}>
              <option value="">Unassigned</option>
              {(team.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Event">
            <Select {...register('eventId')}>
              <option value="">No event</option>
              {(events.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
      </form>
    </Modal>
  );
}
