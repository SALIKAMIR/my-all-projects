import {
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Plus,
  Printer,
  Search,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui'
import {
  api,
  useApiMutation,
  useInvoice,
  useInvoices,
} from '../lib/api'
import { money } from '../lib/format'
import {
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  type Invoice,
  type PaymentMethod,
} from '@shared/types'

export function InvoicesPage() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [page, setPage] = useState(0)
  const pageSize = 20

  const { data, isLoading } = useInvoices({
    q: q.trim() || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    page,
    pageSize,
  })

  const [creating, setCreating] = useState(false)
  const selectedInvoiceId = params.get('id')
  const items = data?.items ?? []
  const total = data?.total ?? 0

  const totalInvoiced = items.reduce((acc, curr) => acc + curr.total, 0)
  const totalReceivable = items.reduce((acc, curr) => acc + curr.balanceDue, 0)
  const totalCollected = items.reduce((acc, curr) => acc + curr.amountPaid, 0)

  return (
    <div className="mx-auto max-w-[1440px] p-5 lg:p-7 space-y-5">
      <PageHeader
        title="Invoices & Commercial Billing"
        subtitle="Manage the complete Lead-to-Cash invoicing cycle, partial collections, aging receivables, and tax compliance."
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-3.5" />
            Create Invoice
          </Button>
        }
      />

      {/* Summary KPI Ribbon */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Total Invoiced Volume</span>
            <div className="text-[20px] font-bold text-white tabular-nums mt-0.5">{money(totalInvoiced)}</div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-blue-500/15 text-blue-400">
            <FileText className="size-4" />
          </span>
        </Card>

        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Total Collected (Realized)</span>
            <div className="text-[20px] font-bold text-[#10B981] tabular-nums mt-0.5">{money(totalCollected)}</div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="size-4" />
          </span>
        </Card>

        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Outstanding Receivables</span>
            <div className="text-[20px] font-bold text-[#F59E0B] tabular-nums mt-0.5">{money(totalReceivable)}</div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-amber-500/15 text-amber-400">
            <Clock className="size-4" />
          </span>
        </Card>
      </div>

      {/* Filter and Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0E1424] p-3 rounded-[8px] border border-white/10">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(0)
              }}
              placeholder="Search by invoice number or client name..."
              className="pl-8 h-8 text-[12.5px]"
            />
          </div>

          <div className="w-40">
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(0)
              }}
              className="h-8 text-[12px]"
            >
              <option value="all">All Statuses</option>
              {INVOICE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st.toUpperCase().replace('_', ' ')}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Invoices Data Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText />}
            title="No invoices found"
            description="Create commercial invoices or convert accepted orders into invoices."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> Create Invoice
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-white/10 bg-[#141C30] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Customer Account</th>
                  <th className="px-4 py-3">Issue Date</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Balance Due</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setParams({ id: inv.id })}
                    className="hover:bg-white/5 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3 font-semibold text-blue-400 group-hover:underline">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{inv.customerName}</div>
                      {inv.customerEmail && <div className="text-[11px] text-[#64748B]">{inv.customerEmail}</div>}
                    </td>
                    <td className="px-4 py-3 text-[#94A3B8] tabular-nums">{inv.issueDate}</td>
                    <td className="px-4 py-3 text-[#94A3B8] tabular-nums">{inv.dueDate}</td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          inv.status === 'paid'
                            ? 'success'
                            : inv.status === 'partially_paid'
                            ? 'warning'
                            : inv.status === 'overdue'
                            ? 'danger'
                            : 'neutral'
                        }
                      >
                        {inv.status.toUpperCase().replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-white">
                      {money(inv.total)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#F59E0B]">
                      {inv.balanceDue > 0 ? money(inv.balanceDue) : <span className="text-[#10B981]">Settled ✓</span>}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => setParams({ id: inv.id })}
                      >
                        View & Collect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      </Card>

      {/* CREATE INVOICE DIALOG */}
      <CreateInvoiceDialog open={creating} onClose={() => setCreating(false)} />

      {/* INVOICE DETAIL & PAYMENT RECORDING DRAWER */}
      {selectedInvoiceId && (
        <InvoiceDetailDrawer id={selectedInvoiceId} onClose={() => setParams({})} />
      )}
    </div>
  )
}

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast()

  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10))
  const [paymentTerms, setPaymentTerms] = useState('Net 30')
  const [gstTreatment, setGstTreatment] = useState('Regular Taxable')
  const [gstin, setGstin] = useState('')
  const [notes, setNotes] = useState('Payment due via bank wire or portal transfer within terms.')

  const [items, setItems] = useState<Array<{ productId?: string; description: string; quantity: number; unitPrice: number; taxRate: number }>>([
    { description: 'Enterprise Platform License', quantity: 1, unitPrice: 15000, taxRate: 0.18 },
  ])

  const addItem = () => {
    setItems([...items, { description: '', quantity: 1, unitPrice: 0, taxRate: 0.18 }])
  }

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const subtotal = items.reduce((acc, curr) => acc + curr.quantity * curr.unitPrice, 0)
  const taxAmount = Math.round(items.reduce((acc, curr) => acc + curr.quantity * curr.unitPrice * curr.taxRate, 0))
  const total = subtotal + taxAmount

  const create = useApiMutation(
    (input: Record<string, unknown>) => api('/sales/invoices', { method: 'POST', json: input }),
    ['invoices', 'overview', 'reports'],
    {
      onSuccess: () => {
        toast('Invoice issued successfully', 'success')
        onClose()
      },
    },
  )

  const handleSubmit = () => {
    if (!customerName.trim()) {
      toast('Customer name is required', 'danger')
      return
    }
    create.mutate({
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim() || undefined,
      billingAddress: billingAddress.trim() || undefined,
      issueDate,
      dueDate,
      paymentTerms,
      gstTreatment,
      gstin: gstin.trim() || undefined,
      notes: notes.trim() || undefined,
      subtotal,
      taxAmount,
      total,
      items,
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create Commercial Invoice"
      description="Issue a new invoice with itemized line items, tax treatment, and payment terms."
      width={680}
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="text-[13px] font-bold text-white">
            Total: <span className="tabular-nums text-blue-400">{money(total)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" loading={create.isPending} onClick={handleSubmit}>
              Issue Invoice
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer / Account Name *">
            <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </Field>
          <Field label="Billing Email">
            <Input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          </Field>
        </div>

        <Field label="Billing Address">
          <Input placeholder="Street, City, State, Country" value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Issue Date">
            <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </Field>
          <Field label="Payment Terms">
            <Select value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)}>
              <option value="Due on Receipt">Due on Receipt</option>
              <option value="Net 15">Net 15</option>
              <option value="Net 30">Net 30</option>
              <option value="Net 60">Net 60</option>
            </Select>
          </Field>
          <Field label="Due Date">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="GST / Tax Treatment">
            <Select value={gstTreatment} onChange={(e) => setGstTreatment(e.target.value)}>
              <option value="Regular Taxable">Taxable Supply (18% Standard)</option>
              <option value="Export Zero Rated">Zero-Rated Export</option>
              <option value="Reverse Charge">Reverse Charge Mechanism</option>
              <option value="Exempt">Exempt / Non-Taxable</option>
            </Select>
          </Field>
          <Field label="GSTIN / Tax ID (Optional)">
            <Input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="e.g. 29AAAAA0000A1Z5" />
          </Field>
        </div>

        {/* Line Items Section */}
        <div className="space-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-white uppercase tracking-wider">Itemized Line Items</span>
            <Button size="xs" variant="outline" onClick={addItem}>
              <Plus className="size-3" /> Add Item
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 rounded-[6px] border border-white/10 bg-[#141C30] p-2 text-[12px]">
                <div className="flex-1">
                  <Input
                    placeholder="Item description..."
                    value={item.description}
                    onChange={(e) => {
                      const updated = [...items]
                      updated[idx].description = e.target.value
                      setItems(updated)
                    }}
                    className="h-7 text-[12px]"
                  />
                </div>
                <div className="w-16">
                  <Input
                    type="number"
                    placeholder="Qty"
                    value={item.quantity}
                    onChange={(e) => {
                      const updated = [...items]
                      updated[idx].quantity = Number(e.target.value)
                      setItems(updated)
                    }}
                    className="h-7 text-[12px]"
                  />
                </div>
                <div className="w-24">
                  <Input
                    type="number"
                    placeholder="Price ($)"
                    value={item.unitPrice}
                    onChange={(e) => {
                      const updated = [...items]
                      updated[idx].unitPrice = Number(e.target.value)
                      setItems(updated)
                    }}
                    className="h-7 text-[12px]"
                  />
                </div>
                <span className="w-20 text-right font-bold tabular-nums text-white">
                  {money(item.quantity * item.unitPrice)}
                </span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="text-[#64748B] hover:text-red-400 p-1"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <Field label="Billing Notes & Instructions">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}

function InvoiceDetailDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, isLoading } = useInvoice(id)
  const [recordingPayment, setRecordingPayment] = useState(false)
  const invoice = data?.invoice
  const payments = data?.payments ?? []

  const printInvoice = () => {
    window.print()
  }

  return (
    <>
      <Drawer
        open={Boolean(id)}
        onClose={onClose}
        title={invoice ? `Invoice ${invoice.invoiceNumber}` : 'Invoice'}
        width={580}
      >
        {isLoading || !invoice ? (
          <div className="p-5 space-y-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="p-5 space-y-5">
            {/* Header Status & Printable Actions */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Invoice Number</span>
                <h3 className="text-[20px] font-bold text-white">{invoice.invoiceNumber}</h3>
              </div>
              <div className="flex items-center gap-2">
                <Button size="xs" variant="outline" onClick={printInvoice}>
                  <Printer className="size-3.5" /> Print / PDF
                </Button>
                {invoice.balanceDue > 0 && (
                  <Button size="xs" variant="primary" onClick={() => setRecordingPayment(true)}>
                    <CreditCard className="size-3.5" /> Record Payment
                  </Button>
                )}
              </div>
            </div>

            {/* Financial Overview Card */}
            <div className="grid grid-cols-3 gap-3 rounded-[8px] border border-white/10 bg-[#141C30] p-3 text-[12.5px]">
              <div>
                <span className="text-[#64748B] block text-[11px]">Total Invoice</span>
                <span className="font-bold text-white text-[15px] tabular-nums">{money(invoice.total)}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Amount Collected</span>
                <span className="font-bold text-[#10B981] text-[15px] tabular-nums">{money(invoice.amountPaid)}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Balance Due</span>
                <span className="font-bold text-[#F59E0B] text-[15px] tabular-nums">
                  {invoice.balanceDue > 0 ? money(invoice.balanceDue) : 'Settled ✓'}
                </span>
              </div>
            </div>

            {/* Client & Dates Info */}
            <div className="grid grid-cols-2 gap-4 text-[12.5px] border-b border-white/10 pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] block">Billed To</span>
                <span className="font-semibold text-white block mt-1">{invoice.customerName}</span>
                {invoice.customerEmail && <span className="text-[#94A3B8] block">{invoice.customerEmail}</span>}
                {invoice.billingAddress && <span className="text-[#64748B] block mt-1">{invoice.billingAddress}</span>}
                {invoice.gstin && <span className="text-blue-400 block mt-1 font-mono text-[11.5px]">GSTIN: {invoice.gstin}</span>}
              </div>
              <div className="space-y-1">
                <div>
                  <span className="text-[#64748B]">Issue Date:</span>{' '}
                  <span className="text-white font-medium">{invoice.issueDate}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Due Date:</span>{' '}
                  <span className="text-white font-medium">{invoice.dueDate}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Terms:</span>{' '}
                  <span className="text-white font-medium">{invoice.paymentTerms}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Status:</span>{' '}
                  <Badge tone={invoice.status === 'paid' ? 'success' : 'warning'}>
                    {invoice.status.toUpperCase()}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Line Items Breakdown */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Line Items</span>
              <div className="rounded-[6px] border border-white/10 overflow-hidden bg-[#141C30]/50">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-white/10 bg-[#141C30] text-[#94A3B8]">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2 text-center">Qty</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {invoice.items?.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 font-medium text-white">{item.description}</td>
                        <td className="px-3 py-2 text-center text-[#94A3B8]">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-[#94A3B8] tabular-nums">{money(item.unitPrice)}</td>
                        <td className="px-3 py-2 text-right font-bold text-white tabular-nums">{money(item.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 text-right text-[12px] pt-2 text-[#94A3B8]">
                <div>Subtotal: <span className="text-white font-medium tabular-nums">{money(invoice.subtotal)}</span></div>
                {invoice.discountAmount > 0 && <div>Discount: <span className="text-red-400 font-medium tabular-nums">-{money(invoice.discountAmount)}</span></div>}
                {invoice.taxAmount > 0 && <div>Tax ({invoice.gstTreatment || 'GST'}): <span className="text-white font-medium tabular-nums">+{money(invoice.taxAmount)}</span></div>}
                <div className="text-[14px] font-bold text-white border-t border-white/10 pt-1 mt-1">
                  Grand Total: <span className="text-blue-400 tabular-nums">{money(invoice.total)}</span>
                </div>
              </div>
            </div>

            {/* Payments Ledger Section */}
            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                  <CreditCard className="size-3.5 text-emerald-400" /> Recorded Payment Transactions
                </span>
                {invoice.balanceDue > 0 && (
                  <Button size="xs" variant="primary" onClick={() => setRecordingPayment(true)}>
                    <Plus className="size-3" /> Record Payment
                  </Button>
                )}
              </div>

              {payments.length === 0 ? (
                <div className="p-4 text-center text-[12px] text-[#64748B] bg-[#141C30]/50 rounded-[6px] border border-white/5">
                  No payments recorded yet for this invoice.
                </div>
              ) : (
                <div className="divide-y divide-white/5 rounded-[6px] border border-white/10 bg-[#141C30]">
                  {payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-3 text-[12.5px]">
                      <div>
                        <span className="font-semibold text-white block">{p.paymentNumber}</span>
                        <span className="text-[#64748B] text-[11px] block">
                          {p.paymentDate} via {p.paymentMethod.replace('_', ' ')} {p.referenceNumber ? `(${p.referenceNumber})` : ''}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-[#10B981] text-[14px] tabular-nums">+{money(p.amount)}</span>
                        <Badge tone="success" className="ml-2">COMPLETED</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* RECORD PAYMENT DIALOG */}
      {invoice && (
        <RecordPaymentDialog
          open={recordingPayment}
          invoice={invoice}
          onClose={() => setRecordingPayment(false)}
        />
      )}
    </>
  )
}

function RecordPaymentDialog({
  open,
  invoice,
  onClose,
}: {
  open: boolean
  invoice: Invoice
  onClose: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState(invoice.balanceDue)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')

  const record = useApiMutation(
    (input: Record<string, unknown>) => api('/sales/payments', { method: 'POST', json: input }),
    ['invoice', 'invoices', 'payments', 'overview', 'reports'],
    {
      onSuccess: () => {
        toast('Payment recorded and ledger updated!', 'success')
        onClose()
      },
    },
  )

  const handleSubmit = () => {
    if (amount <= 0) {
      toast('Payment amount must be greater than zero', 'danger')
      return
    }
    record.mutate({
      invoiceId: invoice.id,
      amount,
      paymentMethod,
      referenceNumber: referenceNumber.trim() || undefined,
      paymentDate,
      notes: notes.trim() || undefined,
    })
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Record Payment & Settlement"
      description={`Record collection for Invoice ${invoice.invoiceNumber} (${invoice.customerName}).`}
      width={460}
      footer={
        <div className="flex items-center gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={record.isPending} onClick={handleSubmit}>
            Record Payment
          </Button>
        </div>
      }
    >
      <div className="space-y-3.5">
        <div className="p-3 rounded-[6px] border border-white/10 bg-[#141C30] flex items-center justify-between text-[12.5px]">
          <div>
            <span className="text-[#64748B] block text-[11px]">Outstanding Balance</span>
            <span className="font-bold text-[#F59E0B] text-[15px] tabular-nums">{money(invoice.balanceDue)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block text-[11px]">Total Invoiced</span>
            <span className="font-bold text-white text-[15px] tabular-nums">{money(invoice.total)}</span>
          </div>
        </div>

        <Field label="Amount to Collect ($) *">
          <Input
            type="number"
            value={amount}
            max={invoice.balanceDue}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
        </Field>

        <Field label="Payment Method">
          <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((pm) => (
              <option key={pm.key} value={pm.key}>
                {pm.label}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Transaction Reference #">
            <Input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g. WIRE-89412 or CHRG_123"
            />
          </Field>
          <Field label="Payment Date">
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Internal Settlement Notes">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Verified by finance team" />
        </Field>
      </div>
    </Dialog>
  )
}
