import { useState } from 'react'
import {
  FileText,
  Layers,
  Package,
  Plus,
  Receipt,
  Trash2,
  ArrowRight,
  CheckCircle2,
  FileCheck,
  Search,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  formatCurrency,
  useToast,
} from '../components/ui'
import {
  api,
  useApiMutation,
  useProducts,
  useProposals,
  useQuotations,
  useSalesOrders,
} from '../lib/api'
import { shortDate } from '../lib/format'

// ==========================================
// 1. QUOTATIONS MODULE
// ==========================================
export function QuotationsPage() {
  const { data, isLoading } = useQuotations()
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')
  const toast = useToast()
  const navigate = useNavigate()

  const items = data?.items ?? []
  const filtered = items.filter(
    (q) =>
      q.quoteNumber.toLowerCase().includes(search.toLowerCase()) ||
      q.customerName.toLowerCase().includes(search.toLowerCase()),
  )

  const updateStatus = useApiMutation(
    ({ id, status }: { id: string; status: string }) =>
      api(`/sales/quotations/${id}`, { method: 'PATCH', json: { status } }),
    ['quotations', 'reports', 'overview'],
    {
      onSuccess: () => toast('Quotation status updated', 'success'),
    },
  )

  const convertToOrder = useApiMutation(
    (q: (typeof items)[0]) =>
      api('/sales/orders', {
        method: 'POST',
        json: {
          customerName: q.customerName,
          quotationId: q.id,
          dealId: q.dealId,
          total: q.total,
          status: 'confirmed',
          paymentStatus: 'unpaid',
          deliveryNotes: `Converted from quotation ${q.quoteNumber}`,
        },
      }),
    ['quotations', 'sales-orders', 'overview'],
    {
      onSuccess: () => {
        toast('Quotation converted to Sales Order', 'success')
        navigate('/sales-orders')
      },
    },
  )

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Commercial Quotations"
        subtitle="Itemized pricing estimates, customer agreements, and automated order conversion."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Create Quotation
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--text-tertiary)]" />
          <input
            type="text"
            placeholder="Search quotes by number or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--surface-base)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Receipt className="w-8 h-8 text-[var(--accent-primary)]" />}
            title="No quotations found"
            description="Draft itemized quotation estimates for your prospective enterprise clients."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-base)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                <tr>
                  <th className="px-5 py-3">Quote #</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Subtotal</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {filtered.map((q) => (
                  <tr key={q.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[var(--accent-primary)]">{q.quoteNumber}</td>
                    <td className="px-5 py-3.5 font-medium text-[var(--text-primary)]">
                      {q.customerName}
                      {q.customerEmail && <div className="text-[11px] text-[var(--text-tertiary)]">{q.customerEmail}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-[var(--text-tertiary)]">{shortDate(q.createdAt)}</td>
                    <td className="px-5 py-3.5">
                      <select
                        value={q.status}
                        onChange={(e) => updateStatus.mutate({ id: q.id, status: e.target.value })}
                        className="bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[11px] font-medium rounded px-2 py-1 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                      >
                        <option value="draft">Draft</option>
                        <option value="sent">Sent</option>
                        <option value="accepted">Accepted</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums text-[var(--text-tertiary)]">{formatCurrency(q.subtotal)}</td>
                    <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[var(--text-primary)]">{formatCurrency(q.total)}</td>
                    <td className="px-5 py-3.5 text-right space-x-2">
                      {q.status === 'accepted' ? (
                        <button
                          onClick={() => convertToOrder.mutate(q)}
                          disabled={convertToOrder.isPending}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors"
                        >
                          <FileCheck className="w-3 h-3" /> Convert to Order
                        </button>
                      ) : (
                        <button
                          onClick={() => updateStatus.mutate({ id: q.id, status: 'accepted' })}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--text-tertiary)] hover:text-emerald-400 transition-colors"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Mark Accepted
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CreateQuoteDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

function CreateQuoteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const { data: productsData } = useProducts()
  const availableProducts = productsData?.items ?? []

  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [terms, setTerms] = useState('Net 30. Validity 15 business days.')
  const [discountAmount, setDiscountAmount] = useState(0)
  const [taxAmount, setTaxAmount] = useState(0)

  const [items, setItems] = useState<Array<{ description: string; quantity: number; unitPrice: number; productId?: string }>>([
    { description: 'Enterprise Platform License (Annual)', quantity: 1, unitPrice: 12000 },
  ])

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const grandTotal = Math.max(0, subtotal - discountAmount + taxAmount)

  const addItem = () => {
    setItems([...items, { description: '', quantity: 1, unitPrice: 1000 }])
  }

  const removeItem = (idx: number) => {
    if (items.length <= 1) return
    setItems(items.filter((_, i) => i !== idx))
  }

  const updateItem = (idx: number, patch: Partial<(typeof items)[0]>) => {
    setItems(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }

  const onSelectCatalogProduct = (idx: number, prodId: string) => {
    const prod = availableProducts.find((p) => p.id === prodId)
    if (!prod) return
    updateItem(idx, {
      productId: prod.id,
      description: prod.name,
      unitPrice: prod.price,
    })
  }

  const create = useApiMutation(
    () =>
      api('/sales/quotations', {
        method: 'POST',
        json: {
          customerName,
          customerEmail,
          subtotal,
          discountAmount,
          taxAmount,
          terms,
          items,
        },
      }),
    ['quotations', 'reports', 'overview'],
    {
      onSuccess: () => {
        toast('Quotation generated successfully', 'success')
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create Commercial Quotation"
      width={720}
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-xs text-[var(--text-secondary)]">
            Quote Total: <span className="font-bold text-[var(--text-primary)] text-sm">{formatCurrency(grandTotal)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              loading={create.isPending}
              disabled={!customerName.trim()}
              onClick={() => create.mutate(undefined)}
            >
              Generate Quotation
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Customer / Account Name *">
            <Input
              placeholder="e.g. Acme Corp"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </Field>
          <Field label="Customer Email">
            <Input
              type="email"
              placeholder="billing@acme.com"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
            />
          </Field>
        </div>

        {/* Itemized Line Items */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider">
              Itemized Quotation Lines
            </label>
            <button
              type="button"
              onClick={addItem}
              className="text-xs text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add Item
            </button>
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center bg-[var(--surface-base)] p-2.5 rounded-lg border border-[var(--border-subtle)]"
              >
                <div className="col-span-12 sm:col-span-5">
                  <div className="flex items-center gap-1.5 mb-1">
                    {availableProducts.length > 0 && (
                      <select
                        onChange={(e) => onSelectCatalogProduct(idx, e.target.value)}
                        className="text-[10px] bg-[var(--surface-raised)] border border-[var(--border-subtle)] text-[var(--text-secondary)] rounded px-1.5 py-0.5 focus:outline-none"
                      >
                        <option value="">Insert from Catalog...</option>
                        {availableProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({formatCurrency(p.price)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Item description"
                    value={it.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                    className="w-full text-xs bg-transparent border-0 text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none"
                  />
                </div>

                <div className="col-span-4 sm:col-span-2">
                  <span className="text-[10px] text-[var(--text-tertiary)] block sm:hidden">Qty</span>
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={it.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    className="w-full text-xs bg-[var(--surface-raised)] border border-[var(--border-subtle)] rounded px-2 py-1 text-[var(--text-primary)] focus:outline-none"
                  />
                </div>

                <div className="col-span-5 sm:col-span-3">
                  <span className="text-[10px] text-[var(--text-tertiary)] block sm:hidden">Unit Price</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Unit Price"
                    value={it.unitPrice}
                    onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    className="w-full text-xs bg-[var(--surface-raised)] border border-[var(--border-subtle)] rounded px-2 py-1 text-right text-[var(--text-primary)] focus:outline-none"
                  />
                </div>

                <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatCurrency(it.quantity * it.unitPrice)}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="text-[var(--text-tertiary)] hover:text-rose-400 p-1 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing Adjustments */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <Field label="Discount Amount ($)">
            <Input
              type="number"
              min="0"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(Number(e.target.value))}
            />
          </Field>
          <Field label="Tax Amount ($)">
            <Input
              type="number"
              min="0"
              value={taxAmount}
              onChange={(e) => setTaxAmount(Number(e.target.value))}
            />
          </Field>
        </div>

        <Field label="Terms & Commercial Conditions">
          <Input value={terms} onChange={(e) => setTerms(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}

// ==========================================
// 2. PROPOSALS MODULE
// ==========================================
export function ProposalsPage() {
  const { data, isLoading } = useProposals()
  const [creating, setCreating] = useState(false)
  const items = data?.items ?? []

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Commercial Proposals"
        subtitle="Enterprise deliverables, statement of work scopes, and sign-off agreements."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Create Proposal
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-8 h-8 text-[var(--accent-primary)]" />}
            title="No proposals recorded"
            description="Build and dispatch comprehensive enterprise proposals for active negotiations."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-base)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                <tr>
                  <th className="px-5 py-3">Proposal Title</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Scope Overview</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Pricing Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">{p.title}</td>
                    <td className="px-5 py-3.5 text-[var(--text-secondary)]">{p.customerName}</td>
                    <td className="px-5 py-3.5 text-[var(--text-tertiary)] truncate max-w-xs">
                      {p.scopeOfWork || 'Full scope enterprise delivery package'}
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={p.status === 'accepted' ? 'success' : 'neutral'}>
                        {p.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(p.pricingTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CreateProposalDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

function CreateProposalDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    title: '',
    customerName: '',
    scopeOfWork: '',
    deliverables: '',
    pricingTotal: 25000,
  })

  const create = useApiMutation(
    () => api('/sales/proposals', { method: 'POST', json: form }),
    ['proposals', 'reports', 'overview'],
    {
      onSuccess: () => {
        toast('Enterprise proposal created successfully', 'success')
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create Enterprise Proposal"
      width={580}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={create.isPending}
            disabled={!form.title.trim() || !form.customerName.trim()}
            onClick={() => create.mutate(undefined)}
          >
            Save Proposal
          </Button>
        </div>
      }
    >
      <div className="space-y-3.5">
        <Field label="Proposal Title *">
          <Input
            placeholder="e.g. Cloud Transformation & SLA Agreement"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Customer Account *">
            <Input
              placeholder="e.g. Globex Systems"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            />
          </Field>
          <Field label="Total Pricing Valuation ($)">
            <Input
              type="number"
              value={form.pricingTotal}
              onChange={(e) => setForm({ ...form, pricingTotal: Number(e.target.value) })}
            />
          </Field>
        </div>
        <Field label="Scope of Work">
          <textarea
            rows={3}
            value={form.scopeOfWork}
            onChange={(e) => setForm({ ...form, scopeOfWork: e.target.value })}
            placeholder="Key operational objectives and implementation roadmap..."
            className="w-full text-xs bg-[var(--surface-base)] border border-[var(--border-subtle)] rounded-lg p-2.5 text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </Field>
        <Field label="Key Deliverables">
          <Input
            placeholder="Architecture design, migration pipeline, 24/7 dedicated support"
            value={form.deliverables}
            onChange={(e) => setForm({ ...form, deliverables: e.target.value })}
          />
        </Field>
      </div>
    </Dialog>
  )
}

// ==========================================
// 3. SALES ORDERS MODULE
// ==========================================
export function SalesOrdersPage() {
  const { data, isLoading } = useSalesOrders()
  const items = data?.items ?? []
  const toast = useToast()
  const navigate = useNavigate()

  const updateStatus = useApiMutation(
    ({ id, status, paymentStatus }: { id: string; status?: string; paymentStatus?: string }) =>
      api(`/sales/orders/${id}`, { method: 'PATCH', json: { status, paymentStatus } }),
    ['sales-orders', 'reports', 'overview'],
    {
      onSuccess: () => toast('Sales Order updated', 'success'),
    },
  )

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Sales Orders & Fulfillment"
        subtitle="Manage confirmed customer orders, monitor fulfillment states, and generate invoices."
        actions={
          <Link
            to="/invoices"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary)]/90 transition-colors shadow-sm"
          >
            <Receipt className="w-3.5 h-3.5" /> Invoices Ledger <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Package className="w-8 h-8 text-[var(--accent-primary)]" />}
            title="No sales orders"
            description="Sales orders appear here once quotations are accepted or commercial orders are booked."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-base)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                <tr>
                  <th className="px-5 py-3">Order #</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Fulfillment</th>
                  <th className="px-5 py-3">Payment</th>
                  <th className="px-5 py-3 text-right">Order Amount</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {items.map((o) => (
                  <tr key={o.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[var(--accent-primary)]">{o.orderNumber}</td>
                    <td className="px-5 py-3.5 font-medium text-[var(--text-primary)]">{o.customerName}</td>
                    <td className="px-5 py-3.5">
                      <select
                        value={o.status}
                        onChange={(e) => updateStatus.mutate({ id: o.id, status: e.target.value })}
                        className="bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[11px] font-medium rounded px-2 py-1 text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="processing">Processing</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge tone={o.paymentStatus === 'paid' ? 'success' : o.paymentStatus === 'partial' ? 'warning' : 'neutral'}>
                        {o.paymentStatus.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(o.total)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => navigate(`/invoices?createForOrder=${encodeURIComponent(o.id)}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-[var(--surface-hover)] hover:bg-[var(--surface-active)] text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                      >
                        <Receipt className="w-3 h-3" /> Issue Invoice
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// ==========================================
// 4. PRODUCTS & CATALOG MODULE
// ==========================================
export function ProductsPage() {
  const { data, isLoading } = useProducts()
  const [creating, setCreating] = useState(false)
  const items = data?.items ?? []
  const toast = useToast()

  const deleteProduct = useApiMutation(
    (id: string) => api(`/sales/products/${id}`, { method: 'DELETE' }),
    ['products'],
    {
      onSuccess: () => toast('Product SKU removed', 'neutral'),
    },
  )

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Products & Services Catalog"
        subtitle="Manage SKU catalog, pricing models, and service packages for standardized quotes."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Add SKU / Product
          </Button>
        }
      />

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Layers className="w-8 h-8 text-[var(--accent-primary)]" />}
            title="Catalog is empty"
            description="Add software packages, support tiers, or billable consulting products."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-base)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                <tr>
                  <th className="px-5 py-3">Product Name</th>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Unit Price</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {items.map((prod) => (
                  <tr key={prod.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-[var(--text-primary)]">
                      {prod.name}
                      {prod.description && <div className="text-[11px] text-[var(--text-tertiary)]">{prod.description}</div>}
                    </td>
                    <td className="px-5 py-3.5 text-[var(--text-tertiary)] font-mono">{prod.sku || '—'}</td>
                    <td className="px-5 py-3.5 text-[var(--text-secondary)]">{prod.category || 'General'}</td>
                    <td className="px-5 py-3.5">
                      <Badge tone={prod.status === 'active' ? 'success' : 'neutral'}>
                        {prod.status.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                      {formatCurrency(prod.price)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => deleteProduct.mutate(prod.id)}
                        className="text-[var(--text-tertiary)] hover:text-rose-400 p-1 rounded transition-colors"
                        title="Delete product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CreateProductDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}

function CreateProductDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Software',
    description: '',
    price: 5000,
  })

  const create = useApiMutation(
    () => api('/sales/products', { method: 'POST', json: form }),
    ['products'],
    {
      onSuccess: () => {
        toast('Product added to catalog', 'success')
        onClose()
      },
    },
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add Catalog Product / Service"
      width={500}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={create.isPending}
            disabled={!form.name.trim()}
            onClick={() => create.mutate(undefined)}
          >
            Save Product
          </Button>
        </div>
      }
    >
      <div className="space-y-3.5">
        <Field label="Product Name *">
          <Input
            placeholder="e.g. Enterprise SLA 24/7"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="SKU Code">
            <Input
              placeholder="e.g. SLA-247-ENT"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
          </Field>
          <Field label="Category">
            <Input
              placeholder="e.g. Support"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Unit Price ($)">
          <Input
            type="number"
            min="0"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
          />
        </Field>
        <Field label="Description">
          <Input
            placeholder="Commercial terms, deliverables summary"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </Field>
      </div>
    </Dialog>
  )
}
