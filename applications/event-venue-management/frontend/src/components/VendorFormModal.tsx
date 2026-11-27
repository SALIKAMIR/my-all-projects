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
import { VENDOR_CATEGORIES, vendorsApi, type VendorInput } from '../services/vendors';
import type { Vendor } from '../types';
import { titleCase } from '../utils/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Vendor name is required').max(120),
  category: z.string().min(1),
  status: z.enum(['ACTIVE', 'INACTIVE', 'BLACKLISTED']),
  rating: z.number().int().min(0).max(5),
  contactName: z.string().max(80).optional(),
  email: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  website: z.string().max(200).optional(),
  addressLine: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  services: z.string().max(400).optional(),
  pricingNotes: z.string().max(1000).optional(),
  notes: z.string().max(4000).optional(),
});
type Values = z.infer<typeof schema>;

export function VendorFormModal({ open, onClose, vendor }: { open: boolean; onClose: () => void; vendor?: Vendor | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const editing = Boolean(vendor);
  const defaults: Values = {
    name: vendor?.name ?? '',
    category: vendor?.category ?? 'CATERING',
    status: (vendor?.status as Values['status']) ?? 'ACTIVE',
    rating: vendor?.rating ?? 0,
    contactName: vendor?.contactName ?? '',
    email: vendor?.email ?? '',
    phone: vendor?.phone ?? '',
    website: vendor?.website ?? '',
    addressLine: vendor?.addressLine ?? '',
    city: vendor?.city ?? '',
    services: vendor?.services?.join(', ') ?? '',
    pricingNotes: vendor?.pricingNotes ?? '',
    notes: vendor?.notes ?? '',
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
  }, [open, vendor, reset]);

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: VendorInput = {
        name: values.name.trim(),
        category: values.category,
        status: values.status,
        rating: values.rating,
        contactName: values.contactName?.trim() || null,
        email: values.email?.trim() || null,
        phone: values.phone?.trim() || null,
        website: values.website?.trim() || null,
        addressLine: values.addressLine?.trim() || null,
        city: values.city?.trim() || null,
        services: (values.services ?? '')
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        pricingNotes: values.pricingNotes?.trim() || null,
        notes: values.notes?.trim() || null,
      };
      return editing && vendor ? vendorsApi.update(vendor.id, payload) : vendorsApi.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Vendor updated' : 'Vendor added');
      queryClient.invalidateQueries({ queryKey: ['vendors'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the vendor'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${vendor?.name}` : 'Add vendor'}
      description="Supplier contact, category and pricing notes for procurement."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Add vendor'}
          </Button>
        </div>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the vendor.'}</InlineNotice>
        ) : null}
        <FormGrid>
          <Field label="Vendor name" error={errors.name?.message} required>
            <Input {...register('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Category">
            <Select {...register('category')}>
              {VENDOR_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleCase(category)}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>
        <FormGrid columns={3}>
          <Field label="Status">
            <Select {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="BLACKLISTED">Blacklisted</option>
            </Select>
          </Field>
          <Field label="Rating" hint="0–5 internal score">
            <Input type="number" min={0} max={5} {...register('rating', { valueAsNumber: true })} />
          </Field>
          <Field label="City">
            <Input {...register('city')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Contact name">
            <Input {...register('contactName')} />
          </Field>
          <Field label="Phone">
            <Input {...register('phone')} />
          </Field>
        </FormGrid>
        <Field label="Email">
          <Input type="email" {...register('email')} />
        </Field>
        <FormGrid>
          <Field label="Website">
            <Input placeholder="https://" {...register('website')} />
          </Field>
          <Field label="Address">
            <Input {...register('addressLine')} />
          </Field>
        </FormGrid>
        <Field label="Services" hint="Comma separated">
          <Input placeholder="Plated dinner, buffet, bar service" {...register('services')} />
        </Field>
        <Field label="Pricing notes">
          <Textarea rows={2} {...register('pricingNotes')} />
        </Field>
        <Field label="Internal notes">
          <Textarea rows={2} {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
