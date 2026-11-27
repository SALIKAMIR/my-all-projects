import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, FileText, Lock, Plus, RefreshCw, ShoppingCart, Trash2, Upload } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, number, percent, titleCase } from '@/lib/format';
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
  Textarea,
} from '@/components/ui/primitives';
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { DataTable } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';

interface BoqItem {
  id: string;
  item_no: string | null;
  description: string;
  category: string | null;
  unit: string;
  length: string | null;
  width: string | null;
  height: string | null;
  quantity: string;
  rate: string;
  amount: string;
  tax_percent: string;
  total: string;
  formula: string | null;
  is_group: boolean;
  cost_code_name?: string | null;
  measurement_label?: string | null;
}

interface BoqDetail {
  boq: {
    id: string;
    project_id: string;
    title: string;
    description: string | null;
    status: string;
    revision: string;
    currency: string;
    tax_percent: string;
    totals: { subtotal: number; tax: number; total: number; itemCount: number };
    approved_at: string | null;
    created_at: string;
  };
  items: BoqItem[];
  estimates: { id: string; title: string; total: string }[];
  canEdit: boolean;
  canApprove: boolean;
  formulas: string[];
}

const FORMULAS = ['MANUAL', 'AREA', 'VOLUME', 'LENGTH', 'PERIMETER', 'COUNT'] as const;

function computeQuantity(input: { formula: string; length?: number | null; width?: number | null; height?: number | null; quantity?: number | null }) {
  const length = Number(input.length ?? 0);
  const width = Number(input.width ?? 0);
  const height = Number(input.height ?? 0);
  switch (input.formula) {
    case 'AREA':
      return length * width;
    case 'VOLUME':
      return length * width * height;
    case 'LENGTH':
      return length;
    case 'PERIMETER':
      return 2 * (length + width);
    case 'COUNT':
    case 'MANUAL':
    default:
      return Number(input.quantity ?? 0);
  }
}

const EMPTY_ITEM = {
  itemNo: '',
  description: '',
  category: '',
  unit: 'm2',
  formula: 'MANUAL',
  length: '',
  width: '',
  height: '',
  quantity: '',
  rate: '',
  taxPercent: '',
};

export function BoqEditorPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { has } = useAuth();
  const [editing, setEditing] = useState<BoqItem | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BoqItem | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const detail = useQuery({
    queryKey: ['boq', id],
    queryFn: () => api.get<BoqDetail>(`/api/boqs/${id}`),
    enabled: Boolean(id),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['boq', id] });
    void queryClient.invalidateQueries({ queryKey: ['boqs'] });
  };

  const recalculate = useMutation({
    mutationFn: () => api.post(`/api/boqs/${id}/recalculate`, {}),
    onSuccess: () => {
      toast.success('Totals recalculated from stored items');
      invalidate();
    },
    onError: (error) => toast.error('Recalculation failed', errorMessage(error)),
  });

  const approve = useMutation({
    mutationFn: () => api.post(`/api/boqs/${id}/approve`, {}),
    onSuccess: () => {
      toast.success('BOQ approved and locked');
      invalidate();
    },
    onError: (error) => toast.error('Approval failed', errorMessage(error)),
  });

  const revise = useMutation({
    mutationFn: () => api.post<{ boqId: string; revision: string }>(`/api/boqs/${id}/revise`, {}),
    onSuccess: (data) => {
      toast.success(`Revision ${data.revision} created`);
      navigate(`/boq/${data.boqId}`);
    },
    onError: (error) => toast.error('Could not create revision', errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (itemId: string) => api.delete(`/api/boqs/${id}/items/${itemId}`),
    onSuccess: () => {
      toast.success('Item deleted');
      setDeleteTarget(null);
      invalidate();
    },
    onError: (error) => toast.error('Could not delete item', errorMessage(error)),
  });

  const totals = detail.data?.boq.totals;

  if (detail.isLoading) return <Spinner label="Loading BOQ" />;
  if (detail.error || !detail.data) {
    return <EmptyState title="BOQ unavailable" description={errorMessage(detail.error)} action={<Button onClick={() => navigate('/boq')}>Back to BOQs</Button>} />;
  }

  const { boq, items } = detail.data;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`Revision ${boq.revision} · ${titleCase(boq.status)}`}
        title={boq.title}
        description={boq.description ?? 'Measured quantities, rates and taxes calculated on the server.'}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => navigate('/boq')}>
              <ArrowLeft className="h-3.5 w-3.5" /> All BOQs
            </Button>
            {detail.data.canEdit ? (
              <>
                <Button variant="secondary" size="sm" onClick={() => recalculate.mutate()} loading={recalculate.isPending}>
                  <RefreshCw className="h-3.5 w-3.5" /> Recalculate
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="h-3.5 w-3.5" /> Import CSV
                </Button>
                <ImportExcelButton boqId={boq.id} />
                <Button variant="primary" size="sm" onClick={() => setEditing('new')}>
                  <Plus className="h-3.5 w-3.5" /> Add item
                </Button>
              </>
            ) : null}
            {has('boq.export') ? (
              <a
                href={`/api/boqs/${boq.id}/export.csv`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </a>
            ) : null}
            {has('boq.view') ? (
              <>
                <a
                  href={`/api/exports/boq/${boq.id}.xlsx`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </a>
                <a
                  href={`/api/exports/boq/${boq.id}.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong bg-surface-panel px-2.5 text-xs text-ink hover:bg-surface-hover"
                >
                  <FileText className="h-3.5 w-3.5" /> PDF
                </a>
              </>
            ) : null}
            {has('procurement.create') ? <RaiseRequisitionButton boqId={boq.id} /> : null}
            {detail.data.canApprove && boq.status !== 'approved' ? (
              <Button variant="primary" size="sm" loading={approve.isPending} onClick={() => approve.mutate()}>
                Approve BOQ
              </Button>
            ) : null}
            {['approved', 'archived'].includes(boq.status) && has('boq.create') ? (
              <Button variant="secondary" size="sm" loading={revise.isPending} onClick={() => revise.mutate()}>
                Create revision
              </Button>
            ) : null}
          </>
        }
      />

      {!detail.data.canEdit ? (
        <div className="flex items-center gap-2 rounded border border-amber/30 bg-amber-soft px-3 py-2 text-xs text-amber">
          <Lock className="h-3.5 w-3.5" />
          This BOQ is {boq.status} and locked for editing. Create a revision to change quantities or rates.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Subtotal" value={currency(totals?.subtotal ?? 0, boq.currency, true)} hint={`${totals?.itemCount ?? items.length} items`} />
        <StatCard label="Tax" value={currency(totals?.tax ?? 0, boq.currency, true)} hint={`${number(boq.tax_percent, 1)}% applied per item`} />
        <StatCard label="Total" value={currency(totals?.total ?? 0, boq.currency, true)} tone="positive" />
        <StatCard
          label="Average rate"
          value={currency(items.length ? Number(totals?.subtotal ?? 0) / Math.max(1, items.length) : 0, boq.currency, true)}
          hint={boq.approved_at ? `Approved ${date(boq.approved_at)}` : 'Not yet approved'}
        />
      </div>

      <Card className="overflow-hidden">
        <DataTable<BoqItem>
          columns={[
            { key: 'item_no', label: '#', width: '64px' },
            {
              key: 'description',
              label: 'Description',
              render: (row) => (
                <div className={row.is_group ? 'font-medium text-ink' : ''}>
                  <p>{row.description}</p>
                  <p className="text-[10px] text-ink-faint">
                    {row.category ?? 'Uncategorised'}
                    {row.measurement_label ? ` · takeoff: ${row.measurement_label}` : ''}
                    {row.cost_code_name ? ` · ${row.cost_code_name}` : ''}
                  </p>
                </div>
              ),
            },
            { key: 'unit', label: 'Unit', width: '70px' },
            { key: 'quantity', label: 'Qty', align: 'right', render: (row) => number(row.quantity, 2) },
            { key: 'rate', label: 'Rate', align: 'right', render: (row) => number(row.rate, 2) },
            { key: 'amount', label: 'Amount', align: 'right', render: (row) => <span className="numeric">{number(row.amount, 2)}</span> },
            { key: 'tax_percent', label: 'Tax %', align: 'right', render: (row) => number(row.tax_percent, 1) },
            { key: 'total', label: 'Total', align: 'right', render: (row) => <span className="numeric text-ink">{currency(row.total, boq.currency)}</span> },
            { key: 'formula', label: 'Formula', render: (row) => <Badge>{row.formula ?? 'MANUAL'}</Badge> },
            {
              key: 'actions',
              label: '',
              align: 'right',
              render: (row) =>
                detail.data.canEdit ? (
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      className="rounded px-1 text-[11px] text-amber hover:underline"
                      onClick={(event) => {
                        event.stopPropagation();
                        setEditing(row);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="rounded p-1 text-ink-faint hover:text-danger"
                      aria-label="Delete item"
                      onClick={(event) => {
                        event.stopPropagation();
                        setDeleteTarget(row);
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ) : null,
            },
          ]}
          rows={items}
          empty="No items yet. Add a measured item or import a CSV."
        />
      </Card>

      {editing ? (
        <ItemModal
          boqId={id}
          item={editing === 'new' ? null : editing}
          currency={boq.currency}
          defaultTax={Number(boq.tax_percent)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            invalidate();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete BOQ item?"
        message="The item is removed and totals are recalculated. This is recorded in the audit log."
        confirmLabel="Delete item"
        destructive
        loading={remove.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />

      <ImportModal
        open={importOpen}
        boqId={id}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setImportOpen(false);
          invalidate();
        }}
      />

      <p className="text-[11px] leading-relaxed text-ink-faint">
        Amount = quantity × rate, rounded to 2 decimals by the server. Total = amount × (1 + tax). Quantity is derived
        from dimensions for AREA, VOLUME, LENGTH and PERIMETER formulas; invalid dimension combinations are rejected.
      </p>
      <Link to={`/commercial?projectId=${boq.project_id}`} className="text-xs text-amber hover:underline">
        Open commercial overview
      </Link>
    </div>
  );
}

function ItemModal({
  boqId,
  item,
  currency: currencyCode,
  defaultTax,
  onClose,
  onSaved,
}: {
  boqId: string;
  item: BoqItem | null;
  currency: string;
  defaultTax: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    itemNo: item?.item_no ?? '',
    description: item?.description ?? '',
    category: item?.category ?? '',
    unit: item?.unit ?? 'm2',
    formula: (item?.formula as string) ?? 'MANUAL',
    length: item?.length ? String(Number(item.length)) : '',
    width: item?.width ? String(Number(item.width)) : '',
    height: item?.height ? String(Number(item.height)) : '',
    quantity: item ? String(Number(item.quantity)) : '',
    rate: item ? String(Number(item.rate)) : '',
    taxPercent: item ? String(Number(item.tax_percent)) : String(defaultTax),
  }));
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const quantity = computeQuantity({
      formula: form.formula,
      length: form.length === '' ? 0 : Number(form.length),
      width: form.width === '' ? 0 : Number(form.width),
      height: form.height === '' ? 0 : Number(form.height),
      quantity: form.quantity === '' ? 0 : Number(form.quantity),
    });
    const amount = Math.round(quantity * Number(form.rate || 0) * 100) / 100;
    const total = Math.round(amount * (1 + Number(form.taxPercent || 0) / 100) * 100) / 100;
    return { quantity, amount, total };
  }, [form]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        itemNo: form.itemNo || null,
        description: form.description,
        category: form.category || null,
        unit: form.unit,
        formula: form.formula,
        length: form.length === '' ? null : Number(form.length),
        width: form.width === '' ? null : Number(form.width),
        height: form.height === '' ? null : Number(form.height),
        quantity: form.quantity === '' ? null : Number(form.quantity),
        rate: Number(form.rate || 0),
        taxPercent: Number(form.taxPercent || 0),
      };
      return item
        ? api.patch(`/api/boqs/${boqId}/items/${item.id}`, payload)
        : api.post(`/api/boqs/${boqId}/items`, payload);
    },
    onSuccess: () => {
      toast.success(item ? 'Item updated' : 'Item added');
      onSaved();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  // silence unused currency prop lint
  void currencyCode;

  return (
    <Modal
      open
      onClose={onClose}
      title={item ? 'Edit measured item' : 'Add measured item'}
      description="Quantities are recomputed on the server. Dimensions are only required by the chosen formula."
      size="lg"
      footer={
        <>
          <span className="mr-auto text-xs text-ink-muted">
            Qty {number(preview.quantity, 3)} · amount {number(preview.amount, 2)} · total {number(preview.total, 2)}
          </span>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
            {item ? 'Save item' : 'Add item'}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Field label="Item number">
            <Input value={form.itemNo} onChange={(event) => setForm({ ...form, itemNo: event.target.value })} />
          </Field>
          <Field label="Category" className="sm:col-span-2">
            <Input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="Concrete works" />
          </Field>
        </div>
        <Field label="Description" required>
          <Textarea rows={2} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Field label="Unit">
            <Select value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
              {['m', 'm2', 'm3', 'no', 'kg', 'ton', 'ls', 'hr'].map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </Select>
          </Field>
          <Field label="Formula">
            <Select value={form.formula} onChange={(event) => setForm({ ...form, formula: event.target.value })}>
              {FORMULAS.map((formula) => (
                <option key={formula} value={formula}>{formula}</option>
              ))}
            </Select>
          </Field>
          <Field label="Tax %">
            <Input type="number" min="0" max="100" step="0.01" value={form.taxPercent} onChange={(event) => setForm({ ...form, taxPercent: event.target.value })} />
          </Field>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-4">
          <Field label="Length">
            <Input type="number" min="0" step="0.001" value={form.length} onChange={(event) => setForm({ ...form, length: event.target.value })} />
          </Field>
          <Field label="Width">
            <Input type="number" min="0" step="0.001" value={form.width} onChange={(event) => setForm({ ...form, width: event.target.value })} />
          </Field>
          <Field label="Height">
            <Input type="number" min="0" step="0.001" value={form.height} onChange={(event) => setForm({ ...form, height: event.target.value })} />
          </Field>
          <Field label="Quantity">
            <Input type="number" min="0" step="0.001" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} disabled={form.formula !== 'MANUAL' && form.formula !== 'COUNT'} />
          </Field>
        </div>
        <Field label="Rate" required>
          <Input type="number" min="0" step="0.01" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })} />
        </Field>
        <div className="rounded border border-hairline bg-surface-panel/60 p-2 text-[11px] text-ink-muted">
          AREA = L×W · VOLUME = L×W×H · LENGTH = L · PERIMETER = 2(L+W) · MANUAL/COUNT use the typed quantity. The
          server recomputes and rejects impossible values.
        </div>
      </div>
    </Modal>
  );
}

function ImportModal({
  open,
  boqId,
  onClose,
  onImported,
}: {
  open: boolean;
  boqId: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const toast = useToast();
  const [csv, setCsv] = useState('Item,Description,Unit,Quantity,Rate,Tax %,Formula\n1,Excavation,m3,120,45,5,VOLUME');
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);

  useEffect(() => {
    if (!open) {
      setRows(null);
      setError(null);
    }
  }, [open]);

  const preview = useMutation({
    mutationFn: () => api.post<{ inserted?: number; rows?: Record<string, unknown>[] }>(`/api/boqs/${boqId}/import`, { csv }),
    onSuccess: (data) => {
      if (data.rows) setRows(data.rows);
      else {
        toast.success(`Imported ${data.inserted ?? 0} items`);
        onImported();
      }
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import BOQ items from CSV"
      description="Header row is required. Unknown columns are ignored; rows are validated before insert."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={preview.isPending} onClick={() => (rows ? onImported() : preview.mutate())}>
            {rows ? 'Done' : 'Validate & import'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Textarea rows={8} value={csv} onChange={(event) => setCsv(event.target.value)} className="font-mono text-[11px]" />
        {rows ? (
          <div className="max-h-40 overflow-auto scroll-thin">
            <DataTable columns={Object.keys(rows[0] ?? {}).slice(0, 6).map((key) => ({ key, label: key }))} rows={rows.map((row, index) => ({ ...row, id: String(index) }))} />
          </div>
        ) : null}
        <p className="text-[11px] text-ink-faint">Export an existing BOQ to get a compatible template.</p>
      </div>
    </Modal>
  );
}

function RaiseRequisitionButton({ boqId }: { boqId: string }) {
  const toast = useToast();
  const navigate = useNavigate();
  const raise = useMutation({
    mutationFn: () =>
      api.post<{ requisitionId: string; number: string; lines: number }>('/api/procurement/requisitions/from-boq', {
        boqId,
      }),
    onSuccess: (data) => {
      toast.success(`Requisition ${data.number} created`, `${data.lines} BOQ line(s) submitted for approval.`);
      navigate(`/procurement?highlight=${data.requisitionId}`);
    },
    onError: (error) => toast.error('Could not raise requisition', errorMessage(error)),
  });
  return (
    <Button variant="secondary" size="sm" loading={raise.isPending} onClick={() => raise.mutate()}>
      <ShoppingCart className="h-3.5 w-3.5" /> Raise requisition
    </Button>
  );
}


function ImportExcelButton({ boqId }: { boqId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const toast = useToast();
  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return api.upload<{ inserted: number; skipped: number }>(`/api/boqs/${boqId}/import-xlsx`, form);
    },
    onSuccess: (data) => {
      toast.success(`${data.inserted} BOQ item(s) imported`, data.skipped ? `${data.skipped} row(s) skipped.` : undefined);
      void queryClient.invalidateQueries({ queryKey: ['boq', boqId] });
      void queryClient.invalidateQueries({ queryKey: ['boqs'] });
      if (inputRef.current) inputRef.current.value = '';
    },
    onError: (error) => {
      toast.error('Excel import failed', errorMessage(error));
      if (inputRef.current) inputRef.current.value = '';
    },
  });
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) upload.mutate(file);
        }}
      />
      <Button variant="secondary" size="sm" loading={upload.isPending} onClick={() => inputRef.current?.click()}>
        <Upload className="h-3.5 w-3.5" /> Import Excel
      </Button>
    </>
  );
}
