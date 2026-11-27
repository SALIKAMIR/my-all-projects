import {
  CheckCircle2,
  CreditCard,
  DollarSign,
  Receipt,
  Search,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import {
  Badge,
  Button,
  Card,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Pagination,
  Skeleton,
} from '../components/ui'
import { usePayments } from '../lib/api'
import { money } from '../lib/format'
import type { Payment } from '@shared/types'

export function PaymentsPage() {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 20

  const { data, isLoading } = usePayments({
    q: q.trim() || undefined,
    page,
    pageSize,
  })

  const [inspectingPayment, setInspectingPayment] = useState<Payment | null>(null)
  const items = data?.items ?? []
  const total = data?.total ?? 0

  const totalCollected = items.reduce((acc, curr) => acc + curr.amount, 0)

  return (
    <div className="mx-auto max-w-[1440px] p-5 lg:p-7 space-y-5">
      <PageHeader
        title="Payments Ledger & Revenue Receipts"
        subtitle="Immutable ledger of verified customer transactions, partial allocations, and settlement receipts."
        actions={
          <div className="flex items-center gap-2">
            <Link to="/invoices">
              <Button variant="primary" size="sm">
                <CreditCard className="size-3.5" />
                Collect from Invoice
              </Button>
            </Link>
          </div>
        }
      />

      {/* Summary KPI Card */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Total Collected in Period</span>
            <div className="text-[20px] font-bold text-[#10B981] tabular-nums mt-0.5">{money(totalCollected)}</div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-emerald-500/15 text-emerald-400">
            <DollarSign className="size-4" />
          </span>
        </Card>

        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Total Completed Transactions</span>
            <div className="text-[20px] font-bold text-white tabular-nums mt-0.5">{total}</div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-blue-500/15 text-blue-400">
            <Receipt className="size-4" />
          </span>
        </Card>

        <Card className="p-3.5 flex items-center justify-between">
          <div>
            <span className="text-[11.5px] font-medium text-[#94A3B8]">Average Payment Size</span>
            <div className="text-[20px] font-bold text-white tabular-nums mt-0.5">
              {total > 0 ? money(Math.round(totalCollected / Math.max(1, items.length))) : '$0'}
            </div>
          </div>
          <span className="grid size-8 place-items-center rounded-[6px] bg-purple-500/15 text-purple-400">
            <CheckCircle2 className="size-4" />
          </span>
        </Card>
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between bg-[#0E1424] p-3 rounded-[8px] border border-white/10">
        <div className="relative min-w-[260px] max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#64748B]" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(0)
            }}
            placeholder="Search by payment #, customer, reference..."
            className="pl-8 h-8 text-[12.5px]"
          />
        </div>
      </div>

      {/* Payments Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Receipt />}
            title="No payment records found"
            description="Payments recorded against client invoices will appear in this verified ledger."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-white/10 bg-[#141C30] text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3">Receipt / Payment #</th>
                  <th className="px-4 py-3">Customer Account</th>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference #</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.map((payment) => (
                  <tr
                    key={payment.id}
                    onClick={() => setInspectingPayment(payment)}
                    className="hover:bg-white/5 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3 font-semibold text-emerald-400 group-hover:underline">
                      {payment.paymentNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-white">{payment.customerName}</td>
                    <td className="px-4 py-3 text-blue-400">
                      <Link
                        to={`/invoices?id=${payment.invoiceId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="hover:underline"
                      >
                        {payment.invoiceNumber || 'View Invoice'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#94A3B8] tabular-nums">{payment.paymentDate}</td>
                    <td className="px-4 py-3 text-[#CBD5E1] capitalize">
                      {payment.paymentMethod.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-[#64748B] font-mono text-[12px]">
                      {payment.referenceNumber || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-[#10B981]">
                      +{money(payment.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge tone="success">COMPLETED</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
      </Card>

      {/* PAYMENT RECEIPT MODAL */}
      {inspectingPayment && (
        <Dialog
          open={Boolean(inspectingPayment)}
          onClose={() => setInspectingPayment(null)}
          title={`Official Payment Receipt — ${inspectingPayment.paymentNumber}`}
          description="Verified transaction ledger record."
          width={480}
          footer={
            <Button variant="secondary" onClick={() => window.print()}>
              Print Receipt
            </Button>
          }
        >
          <div className="space-y-4 text-[13px] text-[#CBD5E1]">
            <div className="p-4 rounded-[8px] border border-white/10 bg-[#141C30] text-center space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">Settled Amount</span>
              <div className="text-[26px] font-bold text-[#10B981] tabular-nums">
                {money(inspectingPayment.amount)}
              </div>
              <Badge tone="success">VERIFIED & COMPLETED</Badge>
            </div>

            <div className="divide-y divide-white/5 space-y-2 text-[12.5px]">
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Customer:</span>
                <span className="font-semibold text-white">{inspectingPayment.customerName}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Invoice ID:</span>
                <span className="font-mono text-blue-400">{inspectingPayment.invoiceId}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Settlement Date:</span>
                <span className="text-white">{inspectingPayment.paymentDate}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[#64748B]">Payment Method:</span>
                <span className="text-white capitalize">{inspectingPayment.paymentMethod.replace('_', ' ')}</span>
              </div>
              {inspectingPayment.referenceNumber && (
                <div className="flex justify-between py-1">
                  <span className="text-[#64748B]">Reference #:</span>
                  <span className="font-mono text-white">{inspectingPayment.referenceNumber}</span>
                </div>
              )}
              {inspectingPayment.notes && (
                <div className="py-2">
                  <span className="text-[#64748B] block text-[11px] font-bold uppercase">Notes:</span>
                  <p className="text-[#94A3B8] text-[12px] mt-0.5">{inspectingPayment.notes}</p>
                </div>
              )}
            </div>
          </div>
        </Dialog>
      )}
    </div>
  )
}
