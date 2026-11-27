import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Download, FileText, MoreHorizontal, Plus, Receipt, Trash2, Wallet } from 'lucide-react';
import { Badge, InvoiceStatusBadge } from '../design-system/Badge';
import { buttonBase, buttonSizes, buttonVariants, Button } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Dropdown, DropdownItem, DropdownLabel } from '../design-system/Dropdown';
import { FilterBar, FilterSelect, SearchInput } from '../design-system/Filters';
import { ConfirmDialog, Modal } from '../design-system/Modal';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Pagination, RowActions, TBody, TD, TH, THead, TableShell, TR } from '../design-system/Table';
import { Page } from '../components/Page';
import { ExpenseFormModal, InvoiceFormModal, PaymentFormModal } from '../components/FinanceModals';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { EXPENSE_CATEGORIES, financeApi, PAYMENT_METHODS } from '../services/finance';
import type { Expense, Invoice, Payment } from '../types';
import { formatDate, money, number, titleCase } from '../utils/format';
import { cn } from '../utils/cn';

export default function FinancePage() {
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const currency = organization?.currency ?? 'USD';
  const [tab, setTab] = useState('invoices');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [voidInvoice, setVoidInvoice] = useState<Invoice | null>(null);
  const [voidPaymentTarget, setVoidPaymentTarget] = useState<Payment | null>(null);
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<Expense | null>(null);
  const debounced = useDebounce(search, 300);

  useEffect(() => setPage(1), [debounced, status, method, category, tab]);

  const summary = useQuery({ queryKey: ['finance', 'summary'], queryFn: () => financeApi.summary() });
  const invoices = useQuery({
    queryKey: ['finance', 'invoices', { q: debounced, status, page }],
    queryFn: () => financeApi.invoices({ q: debounced, status: status || undefined, page, pageSize: 12 }),
    enabled: tab === 'invoices',
  });
  const payments = useQuery({
    queryKey: ['finance', 'payments', { q: debounced, method, page }],
    queryFn: () => financeApi.payments({ q: debounced, method: method || undefined, page, pageSize: 12 }),
    enabled: tab === 'payments',
  });
  const expenses = useQuery({
    queryKey: ['finance', 'expenses', { q: debounced, category, page }],
    queryFn: () => financeApi.expenses({ q: debounced, category: category || undefined, page, pageSize: 12 }),
    enabled: tab === 'expenses',
  });
  const invoiceDetail = useQuery({
    queryKey: ['finance', 'invoices', 'detail', invoiceId],
    queryFn: () => financeApi.invoice(invoiceId!),
    enabled: Boolean(invoiceId),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['finance'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['clients'] });
  };

  const voidInvoiceMutation = useMutation({
    mutationFn: (id: string) => financeApi.voidInvoice(id),
    onSuccess: () => {
      toast.success('Invoice voided');
      setVoidInvoice(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not void the invoice'),
  });

  const voidPaymentMutation = useMutation({
    mutationFn: (id: string) => financeApi.voidPayment(id),
    onSuccess: () => {
      toast.success('Payment voided');
      setVoidPaymentTarget(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not void the payment'),
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (id: string) => financeApi.deleteExpense(id),
    onSuccess: () => {
      toast.success('Expense deleted');
      setDeleteExpenseTarget(null);
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not delete the expense'),
  });

  const totals = summary.data?.totals;
  const detail = invoiceDetail.data?.invoice;
  const detailPaid = invoiceDetail.data?.paid ?? 0;
  const detailBalance = invoiceDetail.data?.balance ?? 0;

  return (
    <Page>
      <PageHeader
        eyebrow="Business"
        title="Finance"
        description="Recorded revenue, production cost, invoices and outstanding balances — no payment processor is connected."
        actions={
          can('finance.write') ? (
            <>
              <Button variant="secondary" icon={<Receipt className="h-3.5 w-3.5" />} onClick={() => setExpenseOpen(true)}>
                Record expense
              </Button>
              <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setPaymentOpen(true)}>
                Record payment
              </Button>
            </>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Revenue recorded" value={money(totals?.revenue ?? 0, currency, { decimals: false })} hint="Receipts in this period" icon={<ArrowUpRight className="h-4 w-4" />} />
        <MetricCard label="Expenses" value={money(totals?.expenses ?? 0, currency, { decimals: false })} hint="Production cost" icon={<ArrowDownRight className="h-4 w-4" />} />
        <MetricCard label="Net profit" value={money(totals?.profit ?? 0, currency, { decimals: false })} hint="Revenue less expenses" icon={<Wallet className="h-4 w-4" />} />
        <MetricCard label="Outstanding" value={money(totals?.outstanding ?? 0, currency, { decimals: false })} hint={`${number(summary.data?.invoiceCount ?? 0)} open invoices`} icon={<FileText className="h-4 w-4" />} />
      </div>

      {summary.data ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <CardHeader title="Invoice aging" subtitle="Outstanding balance by age" />
            <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Current', value: summary.data.aging.current },
                { label: '1–30 days', value: summary.data.aging.days30 },
                { label: '31–60 days', value: summary.data.aging.days60 },
                { label: '60+ days', value: summary.data.aging.days90 },
              ].map((bucket) => (
                <div key={bucket.label} className="rounded-lg bg-surface px-3 py-2.5">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-faint">{bucket.label}</p>
                  <p className="mt-1 text-[13px] font-medium tabular-nums text-ink">{money(bucket.value, currency, { compact: true })}</p>
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Payment mix" subtitle="Recorded receipts by method" />
            <CardBody className="space-y-2.5">
              {summary.data.paymentMethods.length === 0 ? (
                <p className="text-[12px] text-faint">No payments recorded in this period.</p>
              ) : (
                summary.data.paymentMethods.map((item) => (
                  <div key={item.method} className="flex items-center justify-between text-[12px]">
                    <span className="text-muted">{titleCase(item.method)}</span>
                    <span className="tabular-nums text-ink">{money(item.amount, currency, { decimals: false })}</span>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}

      <Tabs
        items={[
          { value: 'invoices', label: 'Invoices', count: invoices.data?.total },
          { value: 'payments', label: 'Payments', count: payments.data?.total },
          { value: 'expenses', label: 'Expenses', count: expenses.data?.total },
        ]}
        value={tab}
        onChange={(value) => { setTab(value); setSearch(''); setStatus(''); setMethod(''); setCategory(''); }}
      />

      <FilterBar>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={tab === 'invoices' ? 'Search invoice number, client…' : tab === 'payments' ? 'Search reference, client, event…' : 'Search expenses…'}
          ariaLabel="Search finance"
        />
        {tab === 'invoices' ? (
          <FilterSelect
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'SENT', label: 'Sent' },
              { value: 'PARTIAL', label: 'Partial' },
              { value: 'PAID', label: 'Paid' },
              { value: 'OVERDUE', label: 'Overdue' },
              { value: 'VOID', label: 'Void' },
            ]}
          />
        ) : tab === 'payments' ? (
          <FilterSelect label="Method" value={method} onChange={setMethod} options={[{ value: '', label: 'All methods' }, ...PAYMENT_METHODS.map((item) => ({ value: item, label: titleCase(item) }))]} />
        ) : (
          <FilterSelect label="Category" value={category} onChange={setCategory} options={[{ value: '', label: 'All categories' }, ...EXPENSE_CATEGORIES.map((item) => ({ value: item, label: titleCase(item) }))]} />
        )}
        {can('finance.write') ? (
          <Button
            variant="secondary"
            onClick={() => (tab === 'invoices' ? setInvoiceOpen(true) : tab === 'payments' ? setPaymentOpen(true) : setExpenseOpen(true))}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            {tab === 'invoices' ? 'New invoice' : tab === 'payments' ? 'Record payment' : 'Record expense'}
          </Button>
        ) : null}
      </FilterBar>

      {tab === 'invoices' ? (
        invoices.isLoading ? (
          <LoadingBlock rows={6} />
        ) : invoices.isError ? (
          <ErrorState message="Could not load invoices" onRetry={() => invoices.refetch()} />
        ) : invoices.data && invoices.data.items.length > 0 ? (
          <TableShell footer={<Pagination page={page} pageSize={12} total={invoices.data.total} onPageChange={setPage} label="invoices" />}>
            <THead>
              <tr>
                <TH>Invoice</TH>
                <TH>Client</TH>
                <TH>Event</TH>
                <TH>Issued</TH>
                <TH>Due</TH>
                <TH>Total</TH>
                <TH>Balance</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {invoices.data.items.map((invoice) => (
                <TR key={invoice.id}>
                  <TD>
                    <button type="button" className="font-mono text-[11.5px] text-ink hover:underline" onClick={() => setInvoiceId(invoice.id)}>
                      {invoice.number}
                    </button>
                  </TD>
                  <TD className="text-[12px] text-muted">
                    {invoice.client ? (
                      <Link to={`/clients/${invoice.client.id}`} className="hover:underline">
                        {invoice.client.name}
                      </Link>
                    ) : '—'}
                  </TD>
                  <TD className="max-w-[160px] truncate text-[12px] text-muted">{invoice.event?.title ?? '—'}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(invoice.issueDate, 'short')}</TD>
                  <TD className="whitespace-nowrap text-[12px] text-faint">{formatDate(invoice.dueDate, 'short')}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(invoice.total, currency, { decimals: false })}</TD>
                  <TD className="text-[12px] tabular-nums text-muted">{invoice.balance !== undefined ? money(invoice.balance, currency, { decimals: false }) : '—'}</TD>
                  <TD><InvoiceStatusBadge status={invoice.status} /></TD>
                  <TD>
                    <RowActions>
                      <Dropdown
                        align="right"
                        trigger={({ toggle }) => (
                          <Button size="sm" variant="ghost" onClick={toggle} aria-label={`Actions for ${invoice.number}`}>
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      >
                        {({ close }) => (
                          <>
                            <DropdownLabel>Invoice</DropdownLabel>
                            <DropdownItem onClick={() => { close(); setInvoiceId(invoice.id); }}>View invoice</DropdownItem>
                            {can('finance.write') && invoice.status !== 'VOID' && invoice.status !== 'PAID' ? (
                              <DropdownItem onClick={() => { close(); setInvoiceId(invoice.id); }}>Record payment</DropdownItem>
                            ) : null}
                            {can('finance.write') && invoice.status !== 'VOID' ? (
                              <DropdownItem danger onClick={() => { close(); setVoidInvoice(invoice); }}>
                                Void invoice
                              </DropdownItem>
                            ) : null}
                          </>
                        )}
                      </Dropdown>
                    </RowActions>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        ) : (
          <EmptyState icon={<FileText className="h-5 w-5" />} title="No invoices" description="Create an invoice to bill a client for an event." />
        )
      ) : null}

      {tab === 'payments' ? (
        payments.isLoading ? (
          <LoadingBlock rows={6} />
        ) : payments.isError ? (
          <ErrorState message="Could not load payments" onRetry={() => payments.refetch()} />
        ) : payments.data && payments.data.items.length > 0 ? (
          <TableShell footer={<Pagination page={page} pageSize={12} total={payments.data.total} onPageChange={setPage} label="payments" />}>
            <THead>
              <tr>
                <TH>Date</TH>
                <TH>Amount</TH>
                <TH>Method</TH>
                <TH>Applied to</TH>
                <TH>Reference</TH>
                <TH>Note</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {payments.data.items.map((payment) => (
                <TR key={payment.id}>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatDate(payment.paidAt)}</TD>
                  <TD className="text-[12px] font-medium tabular-nums text-ink">{money(payment.amount, currency)}</TD>
                  <TD><Badge tone="outline">{titleCase(payment.method)}</Badge></TD>
                  <TD className="text-[12px] text-muted">
                    {payment.invoice ? (
                      <span>{payment.invoice.number} · {payment.invoice.client?.name ?? ''}</span>
                    ) : payment.booking ? (
                      <span>{payment.booking.reference} · {payment.booking.client?.name ?? ''}</span>
                    ) : payment.event ? (
                      <span>{payment.event.title}</span>
                    ) : 'Unallocated'}
                  </TD>
                  <TD className="font-mono text-[11px] text-faint">{payment.reference ?? '—'}</TD>
                  <TD className="max-w-[200px] truncate text-[11.5px] text-faint">{payment.note ?? '—'}</TD>
                  <TD>
                    <RowActions>
                      <a
                        href={financeApi.receiptUrl(payment.id)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open receipt"
                        className={cn(buttonBase, buttonVariants.ghost, buttonSizes.sm)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      {can('finance.write') ? (
                        <Dropdown
                          align="right"
                          trigger={({ toggle }) => (
                            <Button size="sm" variant="ghost" onClick={toggle} aria-label="Payment actions">
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        >
                          {({ close }) => (
                            <DropdownItem danger onClick={() => { close(); setVoidPaymentTarget(payment); }}>
                              Void payment
                            </DropdownItem>
                          )}
                        </Dropdown>
                      ) : null}
                    </RowActions>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        ) : (
          <EmptyState icon={<Receipt className="h-5 w-5" />} title="No payments recorded" description="Record offline payments against an invoice, booking or event." />
        )
      ) : null}

      {tab === 'expenses' ? (
        expenses.isLoading ? (
          <LoadingBlock rows={6} />
        ) : expenses.isError ? (
          <ErrorState message="Could not load expenses" onRetry={() => expenses.refetch()} />
        ) : expenses.data && expenses.data.items.length > 0 ? (
          <TableShell footer={<Pagination page={page} pageSize={12} total={expenses.data.total} onPageChange={setPage} label="expenses" />}>
            <THead>
              <tr>
                <TH>Date</TH>
                <TH>Description</TH>
                <TH>Category</TH>
                <TH>Linked to</TH>
                <TH>Method</TH>
                <TH>Amount</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {expenses.data.items.map((expense) => (
                <TR key={expense.id}>
                  <TD className="whitespace-nowrap text-[12px] text-muted">{formatDate(expense.incurredAt)}</TD>
                  <TD className="max-w-[260px] truncate font-medium text-ink">{expense.description}</TD>
                  <TD><Badge tone="outline">{titleCase(expense.category)}</Badge></TD>
                  <TD className="max-w-[200px] truncate text-[12px] text-muted">
                    {expense.event?.title ?? expense.vendor?.name ?? expense.venue?.name ?? 'General'}
                  </TD>
                  <TD className="text-[12px] text-muted">{titleCase(expense.method)}</TD>
                  <TD className="text-[12px] tabular-nums text-ink">{money(expense.amount, currency)}</TD>
                  <TD>
                    <RowActions>
                      {can('finance.write') ? (
                        <Button size="sm" variant="ghost" aria-label="Delete expense" onClick={() => setDeleteExpenseTarget(expense)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </RowActions>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableShell>
        ) : (
          <EmptyState icon={<Receipt className="h-5 w-5" />} title="No expenses" description="Record production costs to keep profit reporting accurate." />
        )
      ) : null}

      <Modal
        open={Boolean(invoiceId)}
        onClose={() => setInvoiceId(null)}
        size="lg"
        title={detail?.number ?? 'Invoice'}
        description={detail?.client ? `${detail.client.name}${detail.event ? ` · ${detail.event.title}` : ''}` : undefined}
        footer={
          detail ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {can('finance.write') && detail.status !== 'VOID' && detail.status !== 'PAID' ? (
                  <Button size="sm" variant="secondary" onClick={() => setVoidInvoice(detail)}>
                    Void
                  </Button>
                ) : null}
              </div>
              {can('finance.write') && detail.status !== 'VOID' && detail.status !== 'PAID' ? (
                <Button size="sm" variant="primary" loading={invoiceDetail.isFetching} onClick={() => { setInvoiceId(null); setPaymentOpen(true); }}>
                  Record payment
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {invoiceDetail.isLoading ? (
          <LoadingBlock rows={5} />
        ) : !detail ? (
          <ErrorState message="Invoice could not be loaded" onRetry={() => invoiceDetail.refetch()} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-display text-[20px] text-ink">{detail.organization?.name ?? organization?.name}</p>
                <p className="text-[11px] text-faint">{[detail.organization?.addressLine, detail.organization?.city, detail.organization?.country].filter(Boolean).join(', ')}</p>
              </div>
              <div className="text-right">
                <InvoiceStatusBadge status={detail.status} />
                <p className="mt-1 text-[11px] text-faint">Issued {formatDate(detail.issueDate)}</p>
                <p className="text-[11px] text-faint">Due {formatDate(detail.dueDate)}</p>
              </div>
            </div>

            <div className="rounded-lg border border-line">
              <div className="grid grid-cols-[1fr_48px_96px_96px] gap-2 border-b border-line bg-surface px-3 py-2 text-[10px] uppercase tracking-[0.08em] text-faint">
                <span>Description</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Unit</span>
                <span className="text-right">Amount</span>
              </div>
              {(detail.items ?? []).map((item) => (
                <div key={item.id} className="grid grid-cols-[1fr_48px_96px_96px] gap-2 border-b border-line px-3 py-2 text-[12px] last:border-0">
                  <span className="text-ink">{item.description}</span>
                  <span className="text-right tabular-nums text-muted">{Number(item.quantity)}</span>
                  <span className="text-right tabular-nums text-muted">{money(item.unitPrice, currency)}</span>
                  <span className="text-right tabular-nums text-ink">{money(item.amount, currency)}</span>
                </div>
              ))}
            </div>

            <div className="ml-auto w-full max-w-[280px] space-y-1.5 text-[12px]">
              <Row label="Subtotal" value={money(detail.subtotal, currency)} />
              <Row label={`Tax (${Number(detail.taxRate)}%)`} value={money(detail.taxAmount, currency)} />
              <Row label="Total" value={money(detail.total, currency)} strong />
              <Row label="Paid" value={money(detailPaid, currency)} />
              <Row label="Balance" value={money(detailBalance, currency)} strong />
            </div>

            {detail.notes ? <p className="whitespace-pre-line rounded-lg bg-surface px-3 py-2.5 text-[11.5px] text-muted">{detail.notes}</p> : null}

            {detail.payments && detail.payments.length > 0 ? (
              <div>
                <p className="eyebrow mb-2">Payments applied</p>
                <div className="space-y-1.5">
                  {detail.payments.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between text-[11.5px]">
                      <span className="text-muted">{formatDate(payment.paidAt)} · {titleCase(payment.method)}</span>
                      <span className="tabular-nums text-ink">{money(payment.amount, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Modal>

      <PaymentFormModal open={paymentOpen} onClose={() => setPaymentOpen(false)} />
      <ExpenseFormModal open={expenseOpen} onClose={() => setExpenseOpen(false)} />
      <InvoiceFormModal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} />

      <ConfirmDialog
        open={Boolean(voidInvoice)}
        onClose={() => setVoidInvoice(null)}
        onConfirm={() => voidInvoice && voidInvoiceMutation.mutate(voidInvoice.id)}
        loading={voidInvoiceMutation.isPending}
        title={`Void ${voidInvoice?.number ?? 'invoice'}?`}
        description="Voiding keeps the invoice for audit but removes it from outstanding balances. This cannot be undone."
        confirmLabel="Void invoice"
        tone="danger"
      />
      <ConfirmDialog
        open={Boolean(voidPaymentTarget)}
        onClose={() => setVoidPaymentTarget(null)}
        onConfirm={() => voidPaymentTarget && voidPaymentMutation.mutate(voidPaymentTarget.id)}
        loading={voidPaymentMutation.isPending}
        title="Void this payment?"
        description="The receipt remains in the audit trail, but the amount is removed from revenue and allocations."
        confirmLabel="Void payment"
        tone="danger"
      />
      <ConfirmDialog
        open={Boolean(deleteExpenseTarget)}
        onClose={() => setDeleteExpenseTarget(null)}
        onConfirm={() => deleteExpenseTarget && deleteExpenseMutation.mutate(deleteExpenseTarget.id)}
        loading={deleteExpenseMutation.isPending}
        title="Delete this expense?"
        description="This permanently removes the expense from profit calculations."
        confirmLabel="Delete expense"
        tone="danger"
      />
    </Page>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${strong ? 'border-t border-line pt-1.5 font-medium text-ink' : 'text-muted'}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
