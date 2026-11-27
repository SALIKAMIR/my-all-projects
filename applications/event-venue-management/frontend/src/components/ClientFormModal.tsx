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
import { CLIENT_CATEGORIES, clientsApi, type ClientInput } from '../services/clients';
import type { Client } from '../types';
import { titleCase } from '../utils/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Client name is required').max(120),
  company: z.string().max(120).optional(),
  category: z.string().min(1),
  email: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  addressLine: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  country: z.string().max(80).optional(),
  website: z.string().max(200).optional(),
  notes: z.string().max(4000).optional(),
});
type Values = z.infer<typeof schema>;

export function ClientFormModal({ open, onClose, client }: { open: boolean; onClose: () => void; client?: Client | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const editing = Boolean(client);
  const defaults: Values = {
    name: client?.name ?? '',
    company: client?.company ?? '',
    category: client?.category ?? 'CORPORATE',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    addressLine: client?.addressLine ?? '',
    city: client?.city ?? '',
    country: client?.country ?? '',
    website: client?.website ?? '',
    notes: client?.notes ?? '',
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
  }, [open, client, reset]);

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const payload: ClientInput = {
        name: values.name.trim(),
        company: values.company?.trim() || null,
        category: values.category,
        email: values.email?.trim() || null,
        phone: values.phone?.trim() || null,
        addressLine: values.addressLine?.trim() || null,
        city: values.city?.trim() || null,
        country: values.country?.trim() || null,
        website: values.website?.trim() || null,
        notes: values.notes?.trim() || null,
      };
      return editing && client ? clientsApi.update(client.id, payload) : clientsApi.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? 'Client updated' : 'Client added');
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the client'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${client?.name}` : 'Add client'}
      description="Contacts, company details and relationship notes for the CRM."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            {editing ? 'Save changes' : 'Add client'}
          </Button>
        </div>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        {mutation.isError ? (
          <InlineNotice tone="critical">{mutation.error instanceof ApiError ? mutation.error.message : 'Could not save the client.'}</InlineNotice>
        ) : null}
        <FormGrid>
          <Field label="Contact name" error={errors.name?.message} required>
            <Input placeholder="Amara Osei" {...register('name')} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Company">
            <Input placeholder="Osei & Co." {...register('company')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Category">
            <Select {...register('category')}>
              {CLIENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleCase(category)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Phone">
            <Input {...register('phone')} />
          </Field>
        </FormGrid>
        <Field label="Email">
          <Input type="email" {...register('email')} />
        </Field>
        <Field label="Address">
          <Input {...register('addressLine')} />
        </Field>
        <FormGrid columns={3}>
          <Field label="City">
            <Input {...register('city')} />
          </Field>
          <Field label="Country">
            <Input {...register('country')} />
          </Field>
          <Field label="Website">
            <Input placeholder="https://" {...register('website')} />
          </Field>
        </FormGrid>
        <Field label="Relationship notes">
          <Textarea rows={3} placeholder="Preferences, decision makers, history…" {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
