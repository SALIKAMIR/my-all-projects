import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeftRight, Download, PackageMinus, Scale, Warehouse } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, dateTime, number, titleCase } from '@/lib/format';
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
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';

interface InventoryOverview {
  items: { id: string; name: string; unit: string; reorder_level: string; on_hand: string; valuation: string; low_stock: boolean; category: string | null }[];
  warehouses: { id: string; name: string; location: string | null; item_count: number; total_quantity: string | null }[];
  recentTransactions: {
    id: string;
    type: string;
    item_name: string;
    unit: string;
    warehouse_name: string;
    quantity: string;
    balance_after: string;
    reason: string | null;
    user_name: string | null;
    created_at: string;
  }[];
  summary: { totalMaterials: number; lowStock: number; totalValuation: number };
}

type Tab = 'stock' | 'warehouses' | 'movements';

export function InventoryPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();
  const [tab, setTab] = useState<Tab>('stock');
  const [adjustOpen, setAdjustOpen] = useState(false);

  const overview = useQuery({
    queryKey: ['inventory'],
    queryFn: () => api.get<InventoryOverview>('/api/inventory/overview'),
    enabled: has('inventory.view'),
  });

  if (!has('inventory.view')) {
    return <EmptyState title="Stock is restricted" description="Your role does not include stock access." />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Purchasing & stock"
        title="Stock Control"
        description="Live balances per warehouse with every movement audited. Stock can never go negative."
        actions={
          <>
            <a
              href="/api/exports/inventory.xlsx"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
            {has('inventory.approve') ? (
              <Button variant="primary" onClick={() => setAdjustOpen(true)}>
                <Scale className="h-4 w-4" /> Stock adjustment
              </Button>
            ) : null}
          </>
        }
      />

      {overview.isLoading ? (
        <Spinner label="Loading stock" />
      ) : overview.error ? (
        <EmptyState title="Stock unavailable" description={errorMessage(overview.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Materials tracked" value={number(overview.data?.summary.totalMaterials ?? 0)} />
            <StatCard label="Below reorder level" value={number(overview.data?.summary.lowStock ?? 0)} tone={overview.data?.summary.lowStock ? 'danger' : 'positive'} />
            <StatCard label="Stock valuation" value={currency(overview.data?.summary.totalValuation ?? 0, 'INR', true)} />
            <StatCard label="Warehouses" value={number(overview.data?.warehouses.length ?? 0)} icon={<Warehouse className="h-4 w-4" />} />
          </div>

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'stock', label: 'Stock positions', count: overview.data?.items.length },
              { value: 'warehouses', label: 'Warehouses', count: overview.data?.warehouses.length },
              { value: 'movements', label: 'Movements', count: overview.data?.recentTransactions.length },
            ]}
          />

          {tab === 'stock' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'name', label: 'Material' },
                  { key: 'category', label: 'Category', render: (row) => String(row.category ?? '—') },
                  { key: 'on_hand', label: 'On hand', align: 'right', render: (row) => `${number(row.on_hand, 2)} ${String(row.unit)}` },
                  { key: 'reorder_level', label: 'Reorder at', align: 'right', render: (row) => number(row.reorder_level, 2) },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (row) => (row.low_stock ? <Badge tone="danger">Reorder</Badge> : <Badge tone="positive">Healthy</Badge>),
                  },
                  { key: 'valuation', label: 'Value', align: 'right', render: (row) => currency(row.valuation, 'INR', true) },
                ]}
                rows={overview.data?.items ?? []}
                empty="No materials defined. Add material items to start tracking stock."
              />
            </Card>
          ) : null}

          {tab === 'warehouses' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'name', label: 'Warehouse' },
                  { key: 'location', label: 'Location', render: (row) => String(row.location ?? '—') },
                  { key: 'item_count', label: 'Items', align: 'right' },
                  { key: 'total_quantity', label: 'Quantity', align: 'right', render: (row) => number(row.total_quantity, 0) },
                ]}
                rows={overview.data?.warehouses ?? []}
                empty="No warehouses yet."
              />
            </Card>
          ) : null}

          {tab === 'movements' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'created_at', label: 'When', render: (row) => dateTime(row.created_at) },
                  { key: 'type', label: 'Type', render: (row) => <Badge tone={row.type === 'receipt' ? 'positive' : row.type === 'consumption' ? 'warning' : 'neutral'}>{titleCase(String(row.type))}</Badge> },
                  { key: 'item_name', label: 'Material' },
                  { key: 'quantity', label: 'Qty', align: 'right', render: (row) => `${number(row.quantity, 2)} ${String(row.unit)}` },
                  { key: 'balance_after', label: 'Balance', align: 'right', render: (row) => number(row.balance_after, 2) },
                  { key: 'warehouse_name', label: 'Warehouse' },
                  { key: 'reason', label: 'Reason', render: (row) => String(row.reason ?? '—') },
                  { key: 'user_name', label: 'By', render: (row) => String(row.user_name ?? '—') },
                ]}
                rows={overview.data?.recentTransactions ?? []}
                empty="No stock movements recorded."
              />
            </Card>
          ) : null}
        </>
      )}

      <AdjustmentModal
        open={adjustOpen}
        items={overview.data?.items ?? []}
        warehouses={overview.data?.warehouses ?? []}
        onClose={() => setAdjustOpen(false)}
        onSaved={() => {
          setAdjustOpen(false);
          toast.success('Adjustment posted');
          void queryClient.invalidateQueries({ queryKey: ['inventory'] });
        }}
      />
    </div>
  );
}

function AdjustmentModal({
  open,
  items,
  warehouses,
  onClose,
  onSaved,
}: {
  open: boolean;
  items: { id: string; name: string; unit: string }[];
  warehouses: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ warehouseId: warehouses[0]?.id ?? '', itemId: items[0]?.id ?? '', quantity: '', reason: '' });
  const [error, setError] = useState<string | null>(null);

  const adjust = useMutation({
    mutationFn: () =>
      api.post('/api/inventory/adjustments', {
        warehouseId: form.warehouseId,
        itemId: form.itemId,
        quantity: Number(form.quantity),
        reason: form.reason,
      }),
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Stock adjustment"
      description="Positive quantities add stock, negative quantities remove it. A reason is mandatory."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={adjust.isPending} onClick={() => adjust.mutate()}>Post adjustment</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Warehouse">
          <Select value={form.warehouseId} onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Material">
          <Select value={form.itemId} onChange={(event) => setForm({ ...form, itemId: event.target.value })}>
            {items.map((item) => (
              <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
            ))}
          </Select>
        </Field>
        <Field label="Quantity" required hint="Negative removes stock; the server rejects negative balances.">
          <Input type="number" step="0.01" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
        </Field>
        <Field label="Reason" required>
          <Input value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} placeholder="Stock count correction" />
        </Field>
        <div className="flex gap-2 text-[11px] text-ink-faint">
          <PackageMinus className="h-3.5 w-3.5" />
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Every movement stores the resulting balance, the user and the reason.
        </div>
      </div>
    </Modal>
  );
}
