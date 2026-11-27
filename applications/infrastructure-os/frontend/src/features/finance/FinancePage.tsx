import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, monthLabel, number, percent, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

type Tab = 'invoices' | 'cost-codes' | 'contracts' | 'variations' | 'cashflow';

interface Invoice {
  id: string;
  number: string;
  direction: string;
  counterparty: string;
  issue_date: string;
  due_date: string | null;
  amount: string;
  amount_paid: string;
  status: string;
  retention_percent: string;
  tax_amount: string;
}

interface FinanceOverview {
  currency: string;
  summary: {
    approvedBudget: number;
    contractValue: number;
    actualExpenditure: number;
    remainingBudget: number;
    outstandingReceivables: number;
    outstandingPayables: number;
    budgetUtilisation: number;
    approvedVariations: number;
  };
  invoices: Invoice[];
  expenses: { id: string; description: string; amount: string; status: string; expense_date: string; category: string | null }[];
  costCodes: { id: string; code: string; name: string }[];
  varianceByCode: { costCodeId: string; code: string; name: string; budget: number; actual: number; variance: number }[];
  contracts: { id: string; number: string; title: string; counterparty: string | null; value: string; status: string }[];
  variations: { id: string; number: string; title: string; amount: string; status: string; created_at: string }[];
  cashflow: { month: string; inflow: number; outflow: number }[];
}

export function FinancePage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [tab, setTab] = useState<Tab>('invoices');
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [paymentsFor, setPaymentsFor] = useState<Invoice | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();

  const overview = useQuery({
    queryKey: ['finance', projectId],
    queryFn: () => api.get<FinanceOverview>(`/api/finance/overview?projectId=${projectId}`),
    enabled: Boolean(projectId) && has('finance.view'),
  });

  const transition = useMutation({
    mutationFn: (input: { id: string; status: string }) => api.post(`/api/finance/invoices/${input.id}/transition`, { status: input.status }),
    onSuccess: () => {
      toast.success('Invoice status updated');
      void queryClient.invalidateQueries({ queryKey: ['finance', projectId] });
    },
    onError: (error) => toast.error('Transition rejected', errorMessage(error)),
  });

  const summary = overview.data?.summary;
  const outstanding = useMemo(() => (overview.data?.invoices ?? []).filter((invoice) => Number(invoice.amount) - Number(invoice.amount_paid) > 0.5), [overview.data?.invoices]);

  if (!has('finance.view')) {
    return <EmptyState title="Financial data is restricted" description="Your role does not include the finance.view permission." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Commercial"
        title="Financial Control"
        description="Budgets, certified invoices, payments and cost-code variance for the selected project."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {has('finance.create') ? (
              <Button variant="primary" onClick={() => setInvoiceOpen(true)} disabled={!projectId}>
                <Plus className="h-4 w-4" /> New invoice
              </Button>
            ) : null}
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Financial control is project-scoped, with cost codes and certified values." />
      ) : overview.isLoading ? (
        <Spinner label="Loading financials" />
      ) : overview.error ? (
        <EmptyState title="Financials unavailable" description={errorMessage(overview.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Approved budget" value={currency(summary?.approvedBudget ?? 0, overview.data?.currency, true)} hint={`Contract ${currency(summary?.contractValue ?? 0, overview.data?.currency, true)}`} />
            <StatCard label="Actual expenditure" value={currency(summary?.actualExpenditure ?? 0, overview.data?.currency, true)} tone="warning" hint={`${percent(summary?.budgetUtilisation ?? 0, 1)} utilised`} />
            <StatCard label="Receivables" value={currency(summary?.outstandingReceivables ?? 0, overview.data?.currency, true)} tone="positive" hint="Unpaid client invoices" />
            <StatCard label="Payables" value={currency(summary?.outstandingPayables ?? 0, overview.data?.currency, true)} tone="danger" hint="Unpaid supplier invoices" />
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="p-4 lg:col-span-2">
              <h2 className="text-sm font-medium text-ink">Cost variance by code</h2>
              <div className="mt-2 max-h-64 overflow-y-auto scroll-thin">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-ink-faint">
                      <th className="py-1">Code</th>
                      <th className="py-1 text-right">Budget</th>
                      <th className="py-1 text-right">Actual</th>
                      <th className="py-1 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(overview.data?.varianceByCode ?? []).map((row) => (
                      <tr key={row.costCodeId} className="border-t border-hairline/60">
                        <td className="py-1.5 text-ink-soft">{row.code} · {row.name}</td>
                        <td className="py-1.5 text-right tabular">{number(row.budget)}</td>
                        <td className="py-1.5 text-right tabular">{number(row.actual)}</td>
                        <td className={`py-1.5 text-right tabular ${row.variance < 0 ? 'text-danger' : 'text-approve'}`}>{number(row.variance)}</td>
                      </tr>
                    ))}
                    {!overview.data?.varianceByCode.length ? (
                      <tr><td colSpan={4} className="py-3 text-ink-muted">No cost codes with budgets yet.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card className="p-4">
              <h2 className="text-sm font-medium text-ink">Cash position</h2>
              <ul className="mt-2 space-y-1 text-xs text-ink-soft">
                <li className="flex justify-between"><span>Approved variations</span><span className="tabular">{currency(summary?.approvedVariations ?? 0, overview.data?.currency, true)}</span></li>
                <li className="flex justify-between"><span>Remaining budget</span><span className="tabular">{currency(summary?.remainingBudget ?? 0, overview.data?.currency, true)}</span></li>
                <li className="flex justify-between"><span>Invoices outstanding</span><span className="tabular">{outstanding.length}</span></li>
                <li className="flex justify-between"><span>Recorded expenses</span><span className="tabular">{overview.data?.expenses.length ?? 0}</span></li>
              </ul>
              <div className="mt-3 space-y-1">
                {(overview.data?.cashflow ?? []).slice(-6).map((row) => (
                  <div key={row.month} className="flex items-center gap-2 text-[10px] text-ink-faint">
                    <span className="w-16 shrink-0 whitespace-nowrap">{monthLabel(row.month)}</span>
                    <div className="flex-1">
                      <div className="h-1 rounded bg-approve/60" style={{ width: `${Math.min(100, (row.inflow / Math.max(1, row.inflow + row.outflow)) * 100)}%` }} />
                    </div>
                    <span className="tabular">{currency(row.inflow, overview.data?.currency, true)}</span>
                  </div>
                ))}
                {!overview.data?.cashflow.length ? <p className="text-[11px] text-ink-muted">No payments recorded yet.</p> : null}
              </div>
            </Card>
          </div>

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'invoices', label: 'Invoices', count: overview.data?.invoices.length },
              { value: 'cost-codes', label: 'Cost codes', count: overview.data?.costCodes.length },
              { value: 'contracts', label: 'Contracts', count: overview.data?.contracts.length },
              { value: 'variations', label: 'Variations', count: overview.data?.variations.length },
              { value: 'cashflow', label: 'Expenses', count: overview.data?.expenses.length },
            ]}
          />

          {tab === 'invoices' ? (
            <Card className="overflow-hidden">
              <DataTable<Invoice>
                columns={[
                  { key: 'number', label: 'Number' },
                  { key: 'direction', label: 'Type', render: (row) => <Badge tone={row.direction === 'receivable' ? 'positive' : 'warning'}>{titleCase(row.direction)}</Badge> },
                  { key: 'counterparty', label: 'Counterparty' },
                  { key: 'issue_date', label: 'Issued', render: (row) => date(row.issue_date) },
                  { key: 'amount', label: 'Amount', align: 'right', render: (row) => currency(row.amount, overview.data?.currency) },
                  { key: 'amount_paid', label: 'Paid', align: 'right', render: (row) => currency(row.amount_paid, overview.data?.currency) },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) => (
                      <div className="flex justify-end gap-1">
                        <a
                          href={`/api/exports/invoice/${row.id}.pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-7 items-center rounded px-2 text-xs text-ink-soft hover:bg-surface-hover"
                        >
                          PDF
                        </a>
                        {has('finance.edit') && row.status === 'draft' ? (
                          <Button size="sm" variant="ghost" onClick={() => transition.mutate({ id: row.id, status: 'submitted' })}>Submit</Button>
                        ) : null}
                        {has('finance.edit') && row.status === 'submitted' ? (
                          <Button size="sm" variant="ghost" onClick={() => transition.mutate({ id: row.id, status: 'approved' })}>Approve</Button>
                        ) : null}
                        {has('finance.create') && ['approved', 'partially_paid', 'overdue'].includes(row.status) ? (
                          <Button size="sm" variant="ghost" onClick={() => setPaymentsFor(row)}>
                            <Banknote className="h-3 w-3" /> Pay
                          </Button>
                        ) : null}
                      </div>
                    ),
                  },
                ]}
                rows={overview.data?.invoices ?? []}
                empty="No invoices yet. Create a receivable or payable invoice."
              />
            </Card>
          ) : null}

          {tab === 'cost-codes' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'code', label: 'Code' },
                  { key: 'name', label: 'Cost code' },
                  { key: 'budget', label: 'Budget', align: 'right', render: (row) => number(row.budget) },
                  { key: 'actual', label: 'Actual', align: 'right', render: (row) => number(row.actual) },
                  { key: 'variance', label: 'Variance', align: 'right', render: (row) => number(row.variance) },
                ]}
                rows={(overview.data?.varianceByCode ?? []).map((row) => ({ ...row, id: row.costCodeId }))}
                empty="No cost codes defined."
              />
            </Card>
          ) : null}

          {tab === 'contracts' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'Number' },
                  { key: 'title', label: 'Title' },
                  { key: 'counterparty', label: 'Counterparty', render: (row) => String(row.counterparty ?? '—') },
                  { key: 'value', label: 'Value', align: 'right', render: (row) => currency(row.value, overview.data?.currency) },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                ]}
                rows={overview.data?.contracts ?? []}
                empty="No contracts registered."
              />
            </Card>
          ) : null}

          {tab === 'variations' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'Number' },
                  { key: 'title', label: 'Title' },
                  { key: 'amount', label: 'Amount', align: 'right', render: (row) => currency(row.amount, overview.data?.currency) },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  { key: 'created_at', label: 'Raised', render: (row) => date(row.created_at) },
                ]}
                rows={overview.data?.variations ?? []}
                empty="No variation orders raised."
              />
            </Card>
          ) : null}

          {tab === 'cashflow' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'expense_date', label: 'Date', render: (row) => date(row.expense_date) },
                  { key: 'description', label: 'Description' },
                  { key: 'category', label: 'Category', render: (row) => String(row.category ?? '—') },
                  { key: 'amount', label: 'Amount', align: 'right', render: (row) => currency(row.amount, overview.data?.currency) },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                ]}
                rows={overview.data?.expenses ?? []}
                empty="No expenses recorded."
              />
            </Card>
          ) : null}
        </>
      )}

      <InvoiceModal
        open={invoiceOpen}
        projectId={projectId}
        onClose={() => setInvoiceOpen(false)}
        onCreated={() => {
          setInvoiceOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['finance', projectId] });
        }}
      />

      {paymentsFor ? (
        <PaymentModal
          invoice={paymentsFor}
          currencyCode={overview.data?.currency ?? 'INR'}
          onClose={() => setPaymentsFor(null)}
          onPaid={() => {
            setPaymentsFor(null);
            void queryClient.invalidateQueries({ queryKey: ['finance', projectId] });
          }}
        />
      ) : null}
    </div>
  );
}

function InvoiceModal({
  open,
  projectId,
  onClose,
  onCreated,
}: {
  open: boolean;
  projectId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    direction: 'receivable',
    counterparty: '',
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    taxAmount: '0',
    retentionPercent: '0',
    notes: '',
  });
  const [lines, setLines] = useState([{ description: '', quantity: '1', unit: 'item', rate: '0' }]);
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post('/api/finance/invoices', {
        projectId,
        direction: form.direction,
        counterparty: form.counterparty,
        issueDate: form.issueDate,
        dueDate: form.dueDate || null,
        taxAmount: Number(form.taxAmount || 0),
        retentionPercent: Number(form.retentionPercent || 0),
        notes: form.notes || null,
        lines: lines.map((line) => ({
          description: line.description,
          quantity: Number(line.quantity),
          unit: line.unit,
          rate: Number(line.rate),
        })),
      }),
    onSuccess: () => {
      toast.success('Invoice created');
      onCreated();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const total = lines.reduce((sum, line) => sum + Number(line.quantity) * Number(line.rate), 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New invoice"
      description="Line values are summed on the server; retention and tax are applied to the certified amount."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create invoice</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Field label="Direction">
            <Select value={form.direction} onChange={(event) => setForm({ ...form, direction: event.target.value })}>
              <option value="receivable">Receivable (client)</option>
              <option value="payable">Payable (supplier)</option>
            </Select>
          </Field>
          <Field label="Counterparty" required>
            <Input value={form.counterparty} onChange={(event) => setForm({ ...form, counterparty: event.target.value })} />
          </Field>
          <Field label="Issue date">
            <Input type="date" value={form.issueDate} onChange={(event) => setForm({ ...form, issueDate: event.target.value })} />
          </Field>
          <Field label="Due date">
            <Input type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} />
          </Field>
          <Field label="Tax amount">
            <Input type="number" min="0" step="0.01" value={form.taxAmount} onChange={(event) => setForm({ ...form, taxAmount: event.target.value })} />
          </Field>
          <Field label="Retention %">
            <Input type="number" min="0" max="100" step="0.01" value={form.retentionPercent} onChange={(event) => setForm({ ...form, retentionPercent: event.target.value })} />
          </Field>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Lines</p>
            <Button size="sm" variant="ghost" onClick={() => setLines([...lines, { description: '', quantity: '1', unit: 'item', rate: '0' }])}>
              <Plus className="h-3 w-3" /> Add line
            </Button>
          </div>
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div key={index} className="grid grid-cols-[1fr_70px_80px_100px_28px] gap-2">
                <Input value={line.description} placeholder="Description" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, description: event.target.value } : item)))} />
                <Input type="number" min="0" step="0.01" value={line.quantity} aria-label="Quantity" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, quantity: event.target.value } : item)))} />
                <Input value={line.unit} aria-label="Unit" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, unit: event.target.value } : item)))} />
                <Input type="number" min="0" step="0.01" value={line.rate} aria-label="Rate" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, rate: event.target.value } : item)))} />
                <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, i) => i !== index))}>×</Button>
              </div>
            ))}
          </div>
          <p className="mt-2 text-right text-xs text-ink-muted">Certified value: <span className="tabular text-ink">{number(total)}</span></p>
        </div>

        <Field label="Notes">
          <Textarea rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

function PaymentModal({
  invoice,
  currencyCode,
  onClose,
  onPaid,
}: {
  invoice: Invoice;
  currencyCode: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  const toast = useToast();
  const outstanding = Number(invoice.amount) - Number(invoice.amount_paid);
  const [form, setForm] = useState({ amount: String(outstanding.toFixed(2)), method: 'bank_transfer', reference: '', paidAt: new Date().toISOString().slice(0, 10) });
  const [error, setError] = useState<string | null>(null);

  const pay = useMutation({
    mutationFn: () =>
      api.post(`/api/finance/invoices/${invoice.id}/payments`, {
        amount: Number(form.amount),
        method: form.method,
        reference: form.reference || null,
        paidAt: form.paidAt,
      }),
    onSuccess: () => {
      toast.success('Payment recorded');
      onPaid();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Record payment · ${invoice.number}`}
      description={`Outstanding ${currency(outstanding, currencyCode)}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={pay.isPending} onClick={() => pay.mutate()}>Record payment</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Amount" required hint="Cannot exceed the outstanding balance.">
          <Input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
        </Field>
        <Field label="Method">
          <Select value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>
            {['bank_transfer', 'cheque', 'cash', 'letter_of_credit'].map((method) => (
              <option key={method} value={method}>{titleCase(method)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference">
          <Input value={form.reference} onChange={(event) => setForm({ ...form, reference: event.target.value })} />
        </Field>
        <Field label="Paid at">
          <Input type="date" value={form.paidAt} onChange={(event) => setForm({ ...form, paidAt: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
