import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { Button } from '../design-system/Button';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { InlineNotice } from '../design-system/States';
import { useClientOptions, useEventOptions, useVenueOptions } from '../hooks/useLookups';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { bookingsApi, type BookingInput, type ConflictInfo } from '../services/bookings';
import type { Booking } from '../types';
import { formatDateTime, money, toInputDateTime } from '../utils/format';

const schema = z
  .object({
    venueId: z.string().min(1, 'Choose a venue'),
    clientId: z.string().min(1, 'Choose a client'),
    eventId: z.string().optional(),
    startAt: z.string().min(1, 'Choose a start date'),
    endAt: z.string().min(1, 'Choose an end date'),
    guestCount: z.number({ invalid_type_error: 'Enter guest count' }).int().min(0),
    amount: z.number({ invalid_type_error: 'Enter an amount' }).min(0),
    status: z.enum(['INQUIRY', 'TENTATIVE', 'PENDING_APPROVAL', 'CONFIRMED', 'COMPLETED', 'CANCELLED']),
    notes: z.string().max(4000).optional(),
  })
  .refine((values) => new Date(values.endAt) > new Date(values.startAt), {
    message: 'The end time must be after the start time',
    path: ['endAt'],
  });
type Values = z.infer<typeof schema>;

type Availability = { available: boolean; conflicts: ConflictInfo[] } | null;

export function BookingFormModal({ open, onClose, booking }: { open: boolean; onClose: () => void; booking?: Booking | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { organization } = useAuth();
  const venues = useVenueOptions(open);
  const clients = useClientOptions(open);
  const events = useEventOptions(open);
  const [availability, setAvailability] = useState<Availability>(null);
  const currency = organization?.currency ?? 'USD';
  const editing = Boolean(booking);

  const defaults: Values = {
    venueId: booking?.venueId ?? '',
    clientId: booking?.clientId ?? '',
    eventId: booking?.eventId ?? '',
    startAt: toInputDateTime(booking?.startAt ?? new Date(Date.now() + 14 * 86_400_000)),
    endAt: toInputDateTime(booking?.endAt ?? new Date(Date.now() + 14 * 86_400_000 + 8 * 3_600_000)),
    guestCount: booking?.guestCount ?? 0,
    amount: booking ? Number(booking.amount) : 0,
    status: (booking?.status as Values['status']) ?? 'INQUIRY',
    notes: booking?.notes ?? '',
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults });

  useEffect(() => {
    if (open) {
      reset(defaults);
      setAvailability(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, booking, reset]);

  const watched = watch();

  const check = useMutation({
    mutationFn: async () => {
      if (!watched.venueId || !watched.startAt || !watched.endAt) throw new ApiError(400, 'Select a venue and period first.');
      return bookingsApi.availability({
        venueId: watched.venueId,
        startAt: new Date(watched.startAt).toISOString(),
        endAt: new Date(watched.endAt).toISOString(),
        excludeId: booking?.id,
      });
    },
    onSuccess: (data) => setAvailability(data),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not check availability'),
  });

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: BookingInput = {
        venueId: values.venueId,
        clientId: values.clientId,
        eventId: values.eventId || null,
        startAt: new Date(values.startAt).toISOString(),
        endAt: new Date(values.endAt).toISOString(),
        guestCount: values.guestCount,
        amount: values.amount,
        status: values.status,
        notes: values.notes?.trim() || null,
      };
      return editing && booking ? bookingsApi.update(booking.id, payload) : bookingsApi.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Booking updated' : 'Booking created');
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      queryClient.invalidateQueries({ queryKey: ['venues'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['calendar'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the booking'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${booking?.reference}` : 'New booking'}
      description="Confirmed and pending bookings reserve the venue automatically; overlapping reservations are rejected."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            onClick={() => check.mutate()}
            loading={check.isPending}
            disabled={!watched.venueId || !watched.startAt || !watched.endAt}
          >
            Check availability
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Create booking'}
          </Button>
        </div>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the booking.'}</InlineNotice>
        ) : null}
        <FormGrid>
          <Field label="Venue" required error={errors.venueId?.message}>
            <Select {...register('venueId')} aria-invalid={!!errors.venueId}>
              <option value="">Select a venue</option>
              {(venues.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Client" required error={errors.clientId?.message}>
            <Select {...register('clientId')} aria-invalid={!!errors.clientId}>
              <option value="">Select a client</option>
              {(clients.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <Field label="Linked event" hint="Optional — ties the booking to a production">
          <Select {...register('eventId')}>
            <option value="">No event linked</option>
            {(events.data ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <FormGrid>
          <Field label="Starts" required error={errors.startAt?.message}>
            <Input type="datetime-local" {...register('startAt')} aria-invalid={!!errors.startAt} />
          </Field>
          <Field label="Ends" required error={errors.endAt?.message}>
            <Input type="datetime-local" {...register('endAt')} aria-invalid={!!errors.endAt} />
          </Field>
        </FormGrid>
        {availability ? (
          <div className={`rounded-lg px-3.5 py-3 text-[12px] ${availability.available ? 'bg-[#eaf0ea] text-[#4c6a53]' : 'bg-[#f6e8e5] text-[#93483d]'}`}>
            <p className="flex items-center gap-1.5 font-medium">
              {availability.available ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
              {availability.available ? 'Available for this period' : 'Conflicts with existing reservations'}
            </p>
            {availability.conflicts.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {availability.conflicts.map((conflict) => (
                  <li key={conflict.reference}>
                    {conflict.reference} · {formatDateTime(conflict.startAt)} — {formatDateTime(conflict.endAt)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <FormGrid columns={3}>
          <Field label="Guests" error={errors.guestCount?.message}>
            <Input type="number" min={0} {...register('guestCount', { valueAsNumber: true })} />
          </Field>
          <Field label="Booking value" error={errors.amount?.message} hint={money(watched.amount || 0, currency)}>
            <Input type="number" min={0} step="0.01" {...register('amount', { valueAsNumber: true })} />
          </Field>
          <Field label="Status">
            <Select {...register('status')}>
              <option value="INQUIRY">Inquiry</option>
              <option value="TENTATIVE">Tentative</option>
              <option value="PENDING_APPROVAL">Pending approval</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
          </Field>
        </FormGrid>
        <Field label="Notes">
          <Textarea rows={2} placeholder="Access requirements, setup constraints…" {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
