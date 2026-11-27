import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../design-system/Button';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal } from '../design-system/Modal';
import { InlineNotice } from '../design-system/States';
import { useClientOptions, useEventOptions, useVenueOptions, useVendorOptions } from '../hooks/useLookups';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { bookingsApi } from '../services/bookings';
import { EXPENSE_CATEGORIES, financeApi, PAYMENT_METHODS, type ExpenseInput, type InvoiceInput, type PaymentInput } from '../services/finance';
import { money, titleCase, toInputDate } from '../utils/format';

const paymentSchema = z.object({
  amount: z.coerce.number().positive('Enter an amount greater than zero'),
  method: z.string().min(1),
  paidAt: z.string().min(1, 'Choose a date'),
  reference: z.string().max(120).optional(),
  note: z.string().max(2000).optional(),
  invoiceId: z.string().optional(),
  eventId: z.string().optional(),
  bookingId: z.string().optional(),
});
type PaymentValues = z.infer<typeof paymentSchema>;

export function PaymentFormModal({ open, onClose, invoiceId }: { open: boolean; onClose: () => void; invoiceId?: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { organization } = useAuth();
  const currency = organization?.currency ?? 'USD';
  const events = useEventOptions(open);
  const bookings = useQuery({ queryKey: ['bookings', 'options'], queryFn: () => bookingsApi.list({ pageSize: 100 }), enabled: open });
  const invoices = useQuery({ queryKey: ['finance', 'invoices', 'options'], queryFn: () => financeApi.invoices({ pageSize: 100 }), enabled: open });

  const defaults: PaymentValues = {
    amount: 0,
    method: 'BANK_TRANSFER',
    paidAt: toInputDate(new Date()),
    reference: '',
    note: '',
    invoiceId: invoiceId ?? '',
    eventId: '',
    bookingId: '',
  };
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: defaults,
  });

  useEffect(() => {
    if (open) reset({ ...defaults, invoiceId: invoiceId ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId, reset]);

  const amount = watch('amount');
  const selectedInvoice = (invoices.data?.items ?? []).find((item) => item.id === watch('invoiceId'));

  const mutation = useMutation({
    mutationFn: (values: PaymentValues) => {
      const payload: PaymentInput = {
        amount: values.amount,
        method: values.method,
        paidAt: new Date(`${values.paidAt}T12:00:00`).toISOString(),
        reference: values.reference?.trim() || null,
        note: values.note?.trim() || null,
        invoiceId: values.invoiceId || null,
        eventId: values.eventId || null,
        bookingId: values.bookingId || null,
      };
      return financeApi.recordPayment(payload);
    },
    onSuccess: () => {
      toast.success('Payment recorded');
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not record the payment'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a payment"
      description="Payments are recorded manually. No card processor is connected to this deployment."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            Record payment
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        <InlineNotice tone="info">Funds move outside ESSENZIAT. This records the receipt against an invoice, booking or event.</InlineNotice>
        <FormGrid columns={3}>
          <Field label={`Amount (${currency})`} error={errors.amount?.message} required>
            <Input type="number" min={0} step="0.01" {...register('amount')} />
          </Field>
          <Field label="Method">
            <Select {...register('method')}>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {titleCase(method)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Paid on" error={errors.paidAt?.message} required>
            <Input type="date" {...register('paidAt')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Invoice" hint={selectedInvoice ? `Balance ${money(selectedInvoice.balance ?? 0, currency)}` : undefined}>
            <Select {...register('invoiceId')}>
              <option value="">No invoice</option>
              {(invoices.data?.items ?? []).map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.number} · {invoice.client?.name ?? 'Client'} · {money(invoice.total, currency, { compact: true })}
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
        <Field label="Booking">
          <Select {...register('bookingId')}>
            <option value="">No booking</option>
            {(bookings.data?.items ?? []).map((booking) => (
              <option key={booking.id} value={booking.id}>
                {booking.reference} · {booking.client?.name ?? booking.venue?.name ?? 'Booking'}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reference">
          <Input placeholder="Transfer reference or cheque number" {...register('reference')} />
        </Field>
        <Field label="Note">
          <Textarea rows={2} {...register('note')} />
        </Field>
        {amount > 0 ? <p className="text-right text-[12px] text-muted">Recording {money(amount, currency)}</p> : null}
      </form>
    </Modal>
  );
}

const expenseSchema = z.object({
  description: z.string().trim().min(2, 'Describe the expense').max(200),
  category: z.string().min(1),
  amount: z.coerce.number().positive('Enter an amount greater than zero'),
  incurredAt: z.string().min(1),
  method: z.string().min(1),
  reference: z.string().max(120).optional(),
  eventId: z.string().optional(),
  venueId: z.string().optional(),
  vendorId: z.string().optional(),
});
type ExpenseValues = z.infer<typeof expenseSchema>;

export function ExpenseFormModal({ open, onClose, eventId }: { open: boolean; onClose: () => void; eventId?: string | null }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { organization } = useAuth();
  const currency = organization?.currency ?? 'USD';
  const events = useEventOptions(open);
  const venues = useVenueOptions(open);
  const vendors = useVendorOptions(open);

  const defaults: ExpenseValues = {
    description: '',
    category: 'VENDOR',
    amount: 0,
    incurredAt: toInputDate(new Date()),
    method: 'BANK_TRANSFER',
    reference: '',
    eventId: eventId ?? '',
    venueId: '',
    vendorId: '',
  };
  const { register, handleSubmit, reset, formState: { errors } } = useForm<ExpenseValues>({ resolver: zodResolver(expenseSchema), defaultValues: defaults });

  useEffect(() => {
    if (open) reset({ ...defaults, eventId: eventId ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, eventId, reset]);

  const mutation = useMutation({
    mutationFn: (values: ExpenseValues) => {
      const payload: ExpenseInput = {
        description: values.description.trim(),
        category: values.category,
        amount: values.amount,
        incurredAt: new Date(`${values.incurredAt}T12:00:00`).toISOString(),
        method: values.method,
        reference: values.reference?.trim() || null,
        eventId: values.eventId || null,
        venueId: values.venueId || null,
        vendorId: values.vendorId || null,
      };
      return financeApi.recordExpense(payload);
    },
    onSuccess: () => {
      toast.success('Expense recorded');
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not record the expense'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record an expense"
      description="Track production cost against an event, venue or vendor."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={mutation.isPending} onClick={handleSubmit((values) => mutation.mutate(values))}>
            Record expense
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        <Field label="Description" error={errors.description?.message} required>
          <Input placeholder="Lighting rig rental — 2 days" {...register('description')} />
        </Field>
        <FormGrid columns={3}>
          <Field label={`Amount (${currency})`} error={errors.amount?.message} required>
            <Input type="number" min={0} step="0.01" {...register('amount')} />
          </Field>
          <Field label="Category">
            <Select {...register('category')}>
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleCase(category)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Incurred on">
            <Input type="date" {...register('incurredAt')} />
          </Field>
        </FormGrid>
        <FormGrid>
          <Field label="Method">
            <Select {...register('method')}>
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {titleCase(method)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference">
            <Input {...register('reference')} />
          </Field>
        </FormGrid>
        <FormGrid columns={3}>
          <Field label="Event">
            <Select {...register('eventId')}>
              <option value="">None</option>
              {(events.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Venue">
            <Select {...register('venueId')}>
              <option value="">None</option>
              {(venues.data ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Vendor">
            <Select {...register('vendorId')}>
              <option value="">None</option>
              {(vendors.data ?? []).map((option) => (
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

const invoiceSchema = z.object({
  clientId: z.string().min(1, 'Choose a client'),
  eventId: z.string().optional(),
  issueDate: z.string().min(1),
  dueDate: z.string().min(1),
  taxRate: z.coerce.number().min(0).max(100),
  notes: z.string().max(2000).optional(),
  status: z.enum(['DRAFT', 'SENT']),
});
type InvoiceValues = z.infer<typeof invoiceSchema>;

export function InvoiceFormModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { organization } = useAuth();
  const currency = organization?.currency ?? 'USD';
  const clients = useClientOptions(open);
  const events = useEventOptions(open);
  const [items, setItems] = useState([{ description: '', quantity: 1, unitPrice: 0 }]);

  const defaults: InvoiceValues = {
    clientId: '',
    eventId: '',
    issueDate: toInputDate(new Date()),
    dueDate: toInputDate(new Date(Date.now() + 14 * 86_400_000)),
    taxRate: 0,
    notes: '',
    status: 'DRAFT',
  };
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<InvoiceValues>({ resolver: zodResolver(invoiceSchema), defaultValues: defaults });

  useEffect(() => {
    if (open) {
      reset(defaults);
      setItems([{ description: '', quantity: 1, unitPrice: 0 }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reset]);

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const taxRate = Number(useWatch({ control, name: 'taxRate' }) ?? 0);

  const mutation = useMutation({
    mutationFn: (values: InvoiceValues) => {
      const payload: InvoiceInput = {
        clientId: values.clientId,
        eventId: values.eventId || null,
        issueDate: new Date(`${values.issueDate}T12:00:00`).toISOString(),
        dueDate: new Date(`${values.dueDate}T12:00:00`).toISOString(),
        taxRate: values.taxRate,
        notes: values.notes?.trim() || null,
        status: values.status,
        items: items.filter((item) => item.description.trim().length > 0).map((item) => ({ ...item, description: item.description.trim() })),
      };
      return financeApi.createInvoice(payload);
    },
    onSuccess: () => {
      toast.success('Invoice created');
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not create the invoice'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="New invoice"
      description="Line items, tax and payment terms. Drafts can be edited later."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={items.every((item) => !item.description.trim())}
            onClick={handleSubmit((values) => mutation.mutate(values))}
          >
            Create invoice
          </Button>
        </div>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate>
        <FormGrid>
          <Field label="Client" error={errors.clientId?.message} required>
            <Select {...register('clientId')}>
              <option value="">Select a client…</option>
              {(clients.data ?? []).map((option) => (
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
        <FormGrid columns={3}>
          <Field label="Issue date">
            <Input type="date" {...register('issueDate')} />
          </Field>
          <Field label="Due date">
            <Input type="date" {...register('dueDate')} />
          </Field>
          <Field label="Initial status">
            <Select {...register('status')}>
              <option value="DRAFT">Draft</option>
              <option value="SENT">Sent</option>
            </Select>
          </Field>
        </FormGrid>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11.5px] font-medium text-ink">Line items</p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              icon={<Plus className="h-3 w-3" />}
              onClick={() => setItems((current) => [...current, { description: '', quantity: 1, unitPrice: 0 }])}
            >
              Add line
            </Button>
          </div>
          <div className="space-y-2">
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-[1fr_64px_104px_28px] items-center gap-2">
                <Input
                  placeholder="Description"
                  value={item.description}
                  onChange={(event) => setItems((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, description: event.target.value } : row)))}
                />
                <Input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(event) => setItems((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, quantity: Number(event.target.value) } : row)))}
                />
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(event) => setItems((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, unitPrice: Number(event.target.value) } : row)))}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Remove line"
                  onClick={() => setItems((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>

        <FormGrid>
          <Field label="Tax rate %">
            <Input type="number" min={0} max={100} step="0.01" {...register('taxRate')} />
          </Field>
          <Field label="Totals" hint="Subtotal + tax">
            <div className="flex h-9.5 items-center justify-end gap-3 rounded-lg border border-line bg-surface px-3 text-[12px]">
              <span className="text-muted">{money(subtotal, currency)}</span>
              <span className="text-ink">+ {money((subtotal * taxRate) / 100, currency)}</span>
            </div>
          </Field>
        </FormGrid>
        <Field label="Notes">
          <Textarea rows={2} placeholder="Payment terms, bank details…" {...register('notes')} />
        </Field>
      </form>
    </Modal>
  );
}
