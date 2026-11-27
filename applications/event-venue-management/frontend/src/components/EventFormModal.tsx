import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { Button } from '../design-system/Button';
import { InlineNotice } from '../design-system/States';
import { useClientOptions, useTeamOptions, useVenueOptions } from '../hooks/useLookups';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { EVENT_CATEGORIES, eventsApi, type EventInput } from '../services/events';
import type { EventRecord } from '../types';
import { toInputDateTime } from '../utils/format';

const schema = z
  .object({
    title: z.string().trim().min(2, 'Give the event a title').max(140),
    category: z.string().min(1),
    status: z.enum(['INQUIRY', 'PLANNING', 'QUOTATION_SENT', 'CONFIRMED', 'IN_PREPARATION', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    startAt: z.string().min(1, 'Choose a start date'),
    endAt: z.string().min(1, 'Choose an end date'),
    setupAt: z.string().optional(),
    expectedGuests: z.number({ invalid_type_error: 'Enter a number' }).int().min(0).max(1_000_000),
    budget: z.number({ invalid_type_error: 'Enter an amount' }).min(0).max(1_000_000_000),
    venueId: z.string().optional(),
    clientId: z.string().optional(),
    managerId: z.string().optional(),
    description: z.string().max(4000).optional(),
    notes: z.string().max(4000).optional(),
  })
  .refine((values) => new Date(values.endAt) > new Date(values.startAt), {
    message: 'The end time must be after the start time',
    path: ['endAt'],
  });

type Values = z.infer<typeof schema>;

const STATUS_OPTIONS: { value: Values['status']; label: string }[] = [
  { value: 'INQUIRY', label: 'Inquiry' },
  { value: 'PLANNING', label: 'Planning' },
  { value: 'QUOTATION_SENT', label: 'Quotation sent' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'IN_PREPARATION', label: 'In preparation' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function defaults(event?: EventRecord | null): Values {
  const start = event?.startAt ?? new Date(Date.now() + 7 * 86_400_000);
  const end = event?.endAt ?? new Date(new Date(start).getTime() + 6 * 3_600_000);
  return {
    title: event?.title ?? '',
    category: event?.category ?? 'Corporate',
    status: (event?.status as Values['status']) ?? 'PLANNING',
    priority: (event?.priority as Values['priority']) ?? 'MEDIUM',
    startAt: toInputDateTime(start),
    endAt: toInputDateTime(end),
    setupAt: event?.setupAt ? toInputDateTime(event.setupAt) : '',
    expectedGuests: event?.expectedGuests ?? 0,
    budget: event ? Number(event.budget) : 0,
    venueId: event?.venueId ?? '',
    clientId: event?.clientId ?? '',
    managerId: event?.managerId ?? '',
    description: event?.description ?? '',
    notes: event?.notes ?? '',
  };
}

export function EventFormModal({
  open,
  onClose,
  event,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  event?: EventRecord | null;
  onSaved?: (event: EventRecord) => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const venues = useVenueOptions(open);
  const clients = useClientOptions(open);
  const team = useTeamOptions(open);
  const editing = Boolean(event);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults(event) });

  useEffect(() => {
    if (open) reset(defaults(event));
  }, [open, event, reset]);

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: EventInput = {
        title: values.title.trim(),
        category: values.category,
        status: values.status,
        priority: values.priority,
        startAt: new Date(values.startAt).toISOString(),
        endAt: new Date(values.endAt).toISOString(),
        setupAt: values.setupAt ? new Date(values.setupAt).toISOString() : null,
        expectedGuests: values.expectedGuests,
        budget: values.budget,
        venueId: values.venueId || null,
        clientId: values.clientId || null,
        managerId: values.managerId || null,
        description: values.description?.trim() || null,
        notes: values.notes?.trim() || null,
      };
      return editing && event ? eventsApi.update(event.id, payload) : eventsApi.create(payload);
    },
    onSuccess: (data) => {
      toast.success(editing ? 'Event updated' : 'Event created');
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSaved?.(data.event);
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the event'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${event?.code}` : 'New event'}
      description={editing ? 'Update the production brief and scheduled dates.' : 'Capture the brief now — details can be refined as planning progresses.'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the event.'}</InlineNotice>
        ) : null}
        <Field label="Event title" htmlFor="event-title" error={errors.title?.message} required>
          <Input id="event-title" placeholder="e.g. Meridian Leadership Summit" {...register('title')} aria-invalid={!!errors.title} />
        </Field>
        <FormGrid columns={3}>
          <Field label="Category" error={errors.category?.message}>
            <Select {...register('category')}>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Stage">
            <Select {...register('status')}>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select {...register('priority')}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </Select>
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Starts" required error={errors.startAt?.message}>
            <Input type="datetime-local" {...register('startAt')} aria-invalid={!!errors.startAt} />
          </Field>
          <Field label="Ends" required error={errors.endAt?.message}>
            <Input type="datetime-local" {...register('endAt')} aria-invalid={!!errors.endAt} />
          </Field>
        </FormGrid>
        <FormGrid columns={3}>
          <Field label="Load-in / setup" hint="Optional">
            <Input type="datetime-local" {...register('setupAt')} />
          </Field>
          <Field label="Expected guests" error={errors.expectedGuests?.message}>
            <Input type="number" min={0} {...register('expectedGuests', { valueAsNumber: true })} />
          </Field>
          <Field label="Budget" error={errors.budget?.message} hint="Used for margin tracking">
            <Input type="number" min={0} step="0.01" {...register('budget', { valueAsNumber: true })} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Venue">
            <Select {...register('venueId')}>
              <option value="">Not assigned yet</option>
              {(venues.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Client">
            <Select {...register('clientId')}>
              <option value="">No client linked</option>
              {(clients.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <Field label="Event manager">
          <Select {...register('managerId')}>
            <option value="">Unassigned</option>
            {(team.data ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Brief" error={errors.description?.message}>
          <Textarea rows={3} placeholder="What are we producing?" {...register('description')} />
        </Field>
        <Field label="Internal notes">
          <Textarea rows={2} placeholder="Access codes, contacts, constraints…" {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
