import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, number, titleCase } from '@/lib/format';
import {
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

type Tab = 'orders' | 'requisitions' | 'suppliers' | 'quotations';

interface ProcurementOverview {
  orders: { id: string; number: string; supplier_name: string; status: string; order_date: string; total: string; expected_date: string | null }[];
  requisitions: { id: string; number: string; status: string; required_date: string | null; justification: string | null; created_at: string; total: string | null }[];
  suppliers: { id: string; name: string; category: string | null; email: string | null; phone: string | null; order_count: number }[];
  quotations: { id: string; supplier_name: string; amount: string; received_date: string; valid_until: string | null; status: string }[];
  summary: { committedValue: number; openRequisitions: number; pendingApproval: number };
}

const EMPTY_LINE = { description: '', unit: 'no', quantity: '1', rate: '0', taxPercent: '5' };

export function ProcurementPage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [tab, setTab] = useState<Tab>('orders');
  const [requisitionOpen, setRequisitionOpen] = useState(false);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();

  const overview = useQuery({
    queryKey: ['procurement', projectId],
    queryFn: () => api.get<ProcurementOverview>(`/api/procurement/overview?projectId=${projectId}`),
    enabled: Boolean(projectId) && has('procurement.view'),
  });

  const act = useMutation({
    mutationFn: (input: { path: string; body?: unknown }) => api.post(input.path, input.body ?? {}),
    onSuccess: () => {
      toast.success('Purchasing record updated');
      void queryClient.invalidateQueries({ queryKey: ['procurement', projectId] });
    },
    onError: (error) => toast.error('Action rejected', errorMessage(error)),
  });

  if (!has('procurement.view')) {
    return <EmptyState title="Purchasing is restricted" description="Your role does not include purchasing access." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Purchasing & stock"
        title="Purchasing"
        description="Requisitions, tendered quotations and purchase orders with approval gates and committed value."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            <a
              href={`/api/exports/procurement.xlsx${projectId ? `?projectId=${projectId}` : ''}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
            {has('procurement.create') ? (
              <Button variant="primary" disabled={!projectId} onClick={() => setRequisitionOpen(true)}>
                <Plus className="h-4 w-4" /> New requisition
              </Button>
            ) : null}
          </>
        }
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Purchasing records are scoped to a project." />
      ) : overview.isLoading ? (
        <Spinner label="Loading procurement" />
      ) : overview.error ? (
        <EmptyState title="Purchasing unavailable" description={errorMessage(overview.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Committed value" value={currency(overview.data?.summary.committedValue ?? 0, 'INR', true)} />
            <StatCard label="Open requisitions" value={number(overview.data?.summary.openRequisitions ?? 0)} tone="warning" />
            <StatCard label="Orders awaiting approval" value={number(overview.data?.summary.pendingApproval ?? 0)} tone="danger" />
          </div>

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'orders', label: 'Purchase orders', count: overview.data?.orders.length },
              { value: 'requisitions', label: 'Requisitions', count: overview.data?.requisitions.length },
              { value: 'suppliers', label: 'Suppliers', count: overview.data?.suppliers.length },
              { value: 'quotations', label: 'Quotations', count: overview.data?.quotations.length },
            ]}
          />

          {tab === 'orders' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'PO' },
                  { key: 'supplier_name', label: 'Supplier' },
                  { key: 'order_date', label: 'Ordered', render: (row) => date(row.order_date) },
                  { key: 'expected_date', label: 'Expected', render: (row) => (row.expected_date ? date(row.expected_date) : '—') },
                  { key: 'total', label: 'Value', align: 'right', render: (row) => currency(row.total, 'INR') },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) => (
                      <div className="flex justify-end gap-1">
                        {has('procurement.approve') && row.status === 'submitted' ? (
                          <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/api/procurement/orders/${row.id}/approve` })}>Approve</Button>
                        ) : null}
                        {has('procurement.edit') && row.status === 'approved' ? (
                          <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/api/procurement/orders/${row.id}/send` })}>Send</Button>
                        ) : null}
                      </div>
                    ),
                  },
                ]}
                rows={overview.data?.orders ?? []}
                empty="No purchase orders yet. Convert an approved requisition to create one."
              />
            </Card>
          ) : null}

          {tab === 'requisitions' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'number', label: 'Requisition' },
                  { key: 'required_date', label: 'Required', render: (row) => (row.required_date ? date(row.required_date) : '—') },
                  { key: 'justification', label: 'Justification', render: (row) => String(row.justification ?? '—') },
                  { key: 'total', label: 'Estimate', align: 'right', render: (row) => (row.total ? currency(row.total, 'INR') : '—') },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) => (
                      <div className="flex justify-end gap-1">
                        {has('procurement.approve') && row.status === 'submitted' ? (
                          <Button size="sm" variant="ghost" onClick={() => act.mutate({ path: `/api/procurement/requisitions/${row.id}/approve` })}>Approve</Button>
                        ) : null}
                        {has('procurement.create') && row.status === 'approved' ? (
                          <ConvertButton
                            suppliers={overview.data?.suppliers ?? []}
                            onConvert={(supplierId, expectedDate) =>
                              act.mutate({
                                path: `/api/procurement/requisitions/${row.id}/convert`,
                                body: { supplierId, expectedDate: expectedDate || null },
                              })
                            }
                          />
                        ) : null}
                      </div>
                    ),
                  },
                ]}
                rows={overview.data?.requisitions ?? []}
                empty="No requisitions raised."
              />
            </Card>
          ) : null}

          {tab === 'suppliers' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'name', label: 'Supplier' },
                  { key: 'category', label: 'Category', render: (row) => String(row.category ?? '—') },
                  { key: 'email', label: 'Email', render: (row) => String(row.email ?? '—') },
                  { key: 'phone', label: 'Phone', render: (row) => String(row.phone ?? '—') },
                  { key: 'order_count', label: 'Orders', align: 'right' },
                ]}
                rows={overview.data?.suppliers ?? []}
                empty="No suppliers registered."
              />
            </Card>
          ) : null}

          {tab === 'quotations' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'supplier_name', label: 'Supplier' },
                  { key: 'amount', label: 'Quoted', align: 'right', render: (row) => currency(row.amount, 'INR') },
                  { key: 'received_date', label: 'Received', render: (row) => date(row.received_date) },
                  { key: 'valid_until', label: 'Valid until', render: (row) => (row.valid_until ? date(row.valid_until) : '—') },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                ]}
                rows={overview.data?.quotations ?? []}
                empty="No supplier quotations recorded."
              />
            </Card>
          ) : null}
        </>
      )}

      <RequisitionModal
        open={requisitionOpen}
        projectId={projectId}
        onClose={() => setRequisitionOpen(false)}
        onCreated={() => {
          setRequisitionOpen(false);
          void queryClient.invalidateQueries({ queryKey: ['procurement', projectId] });
        }}
      />
    </div>
  );
}

function ConvertButton({
  suppliers,
  onConvert,
}: {
  suppliers: { id: string; name: string }[];
  onConvert: (supplierId: string, expectedDate: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [expectedDate, setExpectedDate] = useState('');
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Create PO</Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Convert to purchase order"
        description="Choose the awarded supplier and expected delivery date."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!supplierId} onClick={() => onConvert(supplierId, expectedDate)}>Create PO</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Supplier" required>
            <Select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Expected delivery">
            <Input type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} />
          </Field>
          {!suppliers.length ? <p className="text-xs text-danger">No suppliers in this workspace yet.</p> : null}
        </div>
      </Modal>
    </>
  );
}

function RequisitionModal({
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
  const [form, setForm] = useState({ requiredDate: '', justification: '' });
  const [lines, setLines] = useState([{ ...EMPTY_LINE }]);
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      api.post('/api/procurement/requisitions', {
        projectId,
        requiredDate: form.requiredDate || null,
        justification: form.justification || null,
        lines: lines.map((line) => ({
          description: line.description,
          unit: line.unit,
          quantity: Number(line.quantity),
          rate: Number(line.rate),
          taxPercent: Number(line.taxPercent),
        })),
      }),
    onSuccess: () => {
      toast.success('Requisition submitted for approval');
      onCreated();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New purchase requisition"
      description="Requisitions require approval before they can be converted into a purchase order."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Submit requisition</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Required by">
            <Input type="date" value={form.requiredDate} onChange={(event) => setForm({ ...form, requiredDate: event.target.value })} />
          </Field>
          <Field label="Justification">
            <Textarea rows={2} value={form.justification} onChange={(event) => setForm({ ...form, justification: event.target.value })} />
          </Field>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Lines</p>
            <Button size="sm" variant="ghost" onClick={() => setLines([...lines, { ...EMPTY_LINE }])}>
              <Plus className="h-3 w-3" /> Add line
            </Button>
          </div>
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div key={index} className="grid grid-cols-[1fr_70px_70px_90px_70px_28px] gap-2">
                <Input value={line.description} placeholder="Description" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, description: event.target.value } : item)))} />
                <Input value={line.unit} aria-label="Unit" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, unit: event.target.value } : item)))} />
                <Input type="number" min="0" step="0.01" value={line.quantity} aria-label="Quantity" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, quantity: event.target.value } : item)))} />
                <Input type="number" min="0" step="0.01" value={line.rate} aria-label="Rate" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, rate: event.target.value } : item)))} />
                <Input type="number" min="0" max="100" value={line.taxPercent} aria-label="Tax percent" onChange={(event) => setLines(lines.map((item, i) => (i === index ? { ...item, taxPercent: event.target.value } : item)))} />
                <Button size="sm" variant="ghost" aria-label="Remove line" onClick={() => setLines(lines.filter((_, i) => i !== index))}>×</Button>
              </div>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-ink-faint">Unit: {titleCase('no')} for count-based items, or a measured unit such as m3.</p>
      </div>
    </Modal>
  );
}
