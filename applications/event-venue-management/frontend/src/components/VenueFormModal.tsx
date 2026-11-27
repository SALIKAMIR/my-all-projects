import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../design-system/Button';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { InlineNotice } from '../design-system/States';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { VENUE_TYPES, venuesApi, type VenueInput } from '../services/venues';
import type { Venue } from '../types';
import { titleCase } from '../utils/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Venue name is required').max(120),
  venueType: z.string().min(1),
  indoorOutdoor: z.enum(['INDOOR', 'OUTDOOR', 'MIXED']),
  capacity: z.number({ invalid_type_error: 'Enter capacity' }).int().min(1, 'Capacity must be at least 1'),
  pricePerDay: z.number({ invalid_type_error: 'Enter a price' }).min(0),
  status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED']),
  city: z.string().max(80).optional(),
  country: z.string().max(80).optional(),
  addressLine: z.string().max(200).optional(),
  contactName: z.string().max(80).optional(),
  contactEmail: z.string().max(160).optional(),
  contactPhone: z.string().max(40).optional(),
  description: z.string().max(4000).optional(),
  facilities: z.string().max(400).optional(),
  amenities: z.string().max(400).optional(),
  maintenanceNote: z.string().max(500).optional(),
  notes: z.string().max(4000).optional(),
});
type Values = z.infer<typeof schema>;

function parseList(value?: string) {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function VenueFormModal({ open, onClose, venue }: { open: boolean; onClose: () => void; venue?: Venue | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const editing = Boolean(venue);

  const defaults: Values = {
    name: venue?.name ?? '',
    venueType: venue?.venueType ?? 'BALLROOM',
    indoorOutdoor: (venue?.indoorOutdoor as Values['indoorOutdoor']) ?? 'INDOOR',
    capacity: venue?.capacity ?? 100,
    pricePerDay: venue ? Number(venue.pricePerDay) : 0,
    status: (venue?.status as Values['status']) ?? 'ACTIVE',
    city: venue?.city ?? '',
    country: venue?.country ?? '',
    addressLine: venue?.addressLine ?? '',
    contactName: venue?.contactName ?? '',
    contactEmail: venue?.contactEmail ?? '',
    contactPhone: venue?.contactPhone ?? '',
    description: venue?.description ?? '',
    facilities: venue?.facilities?.join(', ') ?? '',
    amenities: venue?.amenities?.join(', ') ?? '',
    maintenanceNote: venue?.maintenanceNote ?? '',
    notes: venue?.notes ?? '',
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
  }, [open, venue, reset]);

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: VenueInput = {
        name: values.name.trim(),
        venueType: values.venueType,
        indoorOutdoor: values.indoorOutdoor,
        capacity: values.capacity,
        pricePerDay: values.pricePerDay,
        status: values.status,
        city: values.city?.trim() || null,
        country: values.country?.trim() || null,
        addressLine: values.addressLine?.trim() || null,
        contactName: values.contactName?.trim() || null,
        contactEmail: values.contactEmail?.trim() || null,
        contactPhone: values.contactPhone?.trim() || null,
        description: values.description?.trim() || null,
        facilities: parseList(values.facilities),
        amenities: parseList(values.amenities),
        maintenanceNote: values.maintenanceNote?.trim() || null,
        notes: values.notes?.trim() || null,
      };
      return editing && venue ? venuesApi.update(venue.id, payload) : venuesApi.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Venue updated' : 'Venue added');
      queryClient.invalidateQueries({ queryKey: ['venues'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the venue'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${venue?.name}` : 'Add venue'}
      description="Capacity, pricing and access details feed availability and reporting."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Add venue'}
          </Button>
        </div>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the venue.'}</InlineNotice>
        ) : null}
        <FormGrid>
          <Field label="Venue name" error={errors.name?.message} required>
            <Input placeholder="e.g. The Atrium Hall" {...register('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Type">
            <Select {...register('venueType')}>
              {VENUE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {titleCase(type)}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <FormGrid columns={3}>
          <Field label="Capacity" error={errors.capacity?.message} required>
            <Input type="number" min={1} {...register('capacity', { valueAsNumber: true })} />
          </Field>
          <Field label="Price per day" error={errors.pricePerDay?.message}>
            <Input type="number" min={0} step="0.01" {...register('pricePerDay', { valueAsNumber: true })} />
          </Field>
          <Field label="Setting">
            <Select {...register('indoorOutdoor')}>
              <option value="INDOOR">Indoor</option>
              <option value="OUTDOOR">Outdoor</option>
              <option value="MIXED">Mixed</option>
            </Select>
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Status">
            <Select {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </Field>
          <Field label="Maintenance note" hint="Shown when the venue is unavailable">
            <Input placeholder="Stage rigging inspection" {...register('maintenanceNote')} />
          </Field>
        </FormGrid>
        <Field label="Address">
          <Input placeholder="Street address" {...register('addressLine')} />
        </Field>
        <FormGrid columns={3}>
          <Field label="City">
            <Input {...register('city')} />
          </Field>
          <Field label="Country">
            <Input {...register('country')} />
          </Field>
          <Field label="Contact phone">
            <Input {...register('contactPhone')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Contact name">
            <Input {...register('contactName')} />
          </Field>
          <Field label="Contact email">
            <Input type="email" {...register('contactEmail')} />
          </Field>
        </FormGrid>
        <Field label="Description">
          <Textarea rows={3} placeholder="What makes this space distinctive?" {...register('description')} />
        </Field>
        <FormGrid>
          <Field label="Facilities" hint="Comma separated">
            <Input placeholder="Green room, loading dock, parking" {...register('facilities')} />
          </Field>
          <Field label="Amenities" hint="Comma separated">
            <Input placeholder="AV system, climate control, Wi-Fi" {...register('amenities')} />
          </Field>
        </FormGrid>
        <Field label="Internal notes">
          <Textarea rows={2} {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
