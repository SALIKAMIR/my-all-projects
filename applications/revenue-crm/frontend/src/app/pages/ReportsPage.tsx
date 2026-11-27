import { Download, Filter, TrendingUp, DollarSign, Layers, FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { Button, Card, PageHeader, formatCurrency } from '../components/ui'
import { api } from '../lib/api'

interface ReportsSummary {
  leadsByStatus: Array<{ status: string; count: number; val: number }>
  dealsByStage: Array<{ stage: string; count: number; val: number }>
  quotationsByStatus: Array<{ status: string; count: number; val: number }>
  salesOrdersByStatus: Array<{ status: string; count: number; val: number }>
  contactsByStatus: Array<{ status: string; count: number }>
  generatedAt: number
}

export function ReportsPage() {
  const [range, setRange] = useState('all')
  const { data } = useQuery({
    queryKey: ['reports-summary', range],
    queryFn: () => api<ReportsSummary>(`/reports/summary?range=${range}`),
  })

  const exportSummaryCSV = () => {
    if (!data) return
    const rows = [
      ['Category', 'Metric/Stage', 'Count', 'Value ($)'],
      ...data.leadsByStatus.map((l) => ['Lead', l.status, String(l.count), String(l.val || 0)]),
      ...data.dealsByStage.map((d) => ['Deal', d.stage, String(d.count), String(d.val || 0)]),
      ...data.quotationsByStatus.map((q) => ['Quotation', q.status, String(q.count), String(q.val || 0)]),
      ...data.salesOrdersByStatus.map((o) => ['Sales Order', o.status, String(o.count), String(o.val || 0)]),
    ]
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `essenziat_revenue_report_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const exportBackendCSV = (type: 'deals' | 'leads' | 'invoices' | 'quotations') => {
    window.open(`/api/reports/export?type=${type}`, '_blank')
  }

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8 space-y-6">
      <PageHeader
        title="Revenue & Commercial Analytics"
        subtitle="Audited database aggregations across lead-to-cash pipeline, sales throughput, and realizations."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-base)] p-1 text-xs font-medium text-[var(--text-secondary)] shadow-sm">
              <Filter className="ml-1.5 size-3.5 text-[var(--text-tertiary)]" />
              {(['all', '30d', '90d', 'ytd'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                    range === r
                      ? 'bg-[var(--accent-primary)] text-white font-semibold'
                      : 'hover:text-[var(--text-primary)]'
                  }`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>

            <Button variant="secondary" onClick={exportSummaryCSV}>
              <Download className="size-3.5" />
              Export Summary CSV
            </Button>
          </div>
        }
      />

      {/* Quick Links Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/forecast"
          className="p-4 rounded-xl bg-[var(--surface-raised)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">Revenue Forecasting</div>
              <div className="text-[11px] text-[var(--text-tertiary)]">Stage-weighted pipeline & AR aging</div>
            </div>
          </div>
        </Link>

        <Link
          to="/invoices"
          className="p-4 rounded-xl bg-[var(--surface-raised)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">Invoices & Receivables</div>
              <div className="text-[11px] text-[var(--text-tertiary)]">Tax invoicing & overdue tracking</div>
            </div>
          </div>
        </Link>

        <Link
          to="/deals"
          className="p-4 rounded-xl bg-[var(--surface-raised)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] transition-colors flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">Opportunity Pipeline</div>
              <div className="text-[11px] text-[var(--text-tertiary)]">Interactive Kanban board & stages</div>
            </div>
          </div>
        </Link>
      </div>

      {/* Analytics Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Deals by Stage */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Pipeline Value by Stage</h3>
              <p className="text-xs text-[var(--text-tertiary)]">Deal distribution and converted revenue</p>
            </div>
            <button
              onClick={() => exportBackendCSV('deals')}
              className="text-[11px] text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3 h-3" /> Export Raw Deals
            </button>
          </div>

          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {data?.dealsByStage.map((d) => (
              <div key={d.stage} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-semibold capitalize text-[var(--text-primary)]">{d.stage}</span>
                <div className="flex items-center gap-4">
                  <span className="text-[var(--text-tertiary)]">{d.count} deals</span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">{formatCurrency(d.val || 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Lead Source & Status Breakdown */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Leads Volume by Qualification</h3>
              <p className="text-xs text-[var(--text-tertiary)]">Prospect throughput and conversion funnel</p>
            </div>
            <button
              onClick={() => exportBackendCSV('leads')}
              className="text-[11px] text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3 h-3" /> Export Raw Leads
            </button>
          </div>

          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {data?.leadsByStatus.map((l, i) => (
              <div key={i} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-semibold capitalize text-[var(--text-primary)]">{l.status}</span>
                <div className="flex items-center gap-4">
                  <span className="text-[var(--text-tertiary)]">{l.count} leads</span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">{formatCurrency(l.val || 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Quotations Status Report */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Commercial Quotations Velocity</h3>
              <p className="text-xs text-[var(--text-tertiary)]">Drafted vs accepted customer quotations</p>
            </div>
            <button
              onClick={() => exportBackendCSV('quotations')}
              className="text-[11px] text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3 h-3" /> Export Quotes
            </button>
          </div>

          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {data?.quotationsByStatus.map((q) => (
              <div key={q.status} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-semibold capitalize text-[var(--text-primary)]">{q.status}</span>
                <div className="flex items-center gap-4">
                  <span className="text-[var(--text-tertiary)]">{q.count} quotes</span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">{formatCurrency(q.val || 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Sales Orders Fulfilment */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Sales Orders Fulfillment Status</h3>
              <p className="text-xs text-[var(--text-tertiary)]">Booked orders vs fulfillment delivery pipeline</p>
            </div>
            <button
              onClick={() => exportBackendCSV('invoices')}
              className="text-[11px] text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3 h-3" /> Export Invoices
            </button>
          </div>

          <div className="mt-4 divide-y divide-[var(--border-subtle)]">
            {data?.salesOrdersByStatus.map((o) => (
              <div key={o.status} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-semibold capitalize text-[var(--text-primary)]">{o.status}</span>
                <div className="flex items-center gap-4">
                  <span className="text-[var(--text-tertiary)]">{o.count} orders</span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">{formatCurrency(o.val || 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
