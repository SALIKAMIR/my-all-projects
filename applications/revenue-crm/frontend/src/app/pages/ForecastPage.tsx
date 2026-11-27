import { useState } from 'react'
import {
  TrendingUp,
  DollarSign,
  AlertCircle,
  Clock,
  CheckCircle2,
  Calendar,
  Layers,
  ChevronRight,
  Info,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react'
import { Link } from 'react-router'
import { useForecast, useInvoicesAging } from '../lib/api'
import { formatCurrency } from '../lib/format'
import { Badge, Card, Skeleton } from '../components/ui'

export function ForecastPage() {
  const { data: forecastData, isLoading: loadingForecast } = useForecast()
  const { data: agingData, isLoading: loadingAging } = useInvoicesAging()
  const [stageFilter, setStageFilter] = useState<string>('all')

  if (loadingForecast || loadingAging) {
    return (
      <div className="p-8 space-y-6 max-w-7xl mx-auto">
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-96" />
      </div>
    )
  }

  const summary = forecastData?.summary || {
    totalPipelineValue: 0,
    weightedForecast: 0,
    commitForecast: 0,
    bestCaseForecast: 0,
    totalInvoiced: 0,
    totalReceivable: 0,
    totalCollected: 0,
    activeOpportunityCount: 0,
  }

  const opportunities = forecastData?.opportunities || []
  const filteredOpps = stageFilter === 'all' ? opportunities : opportunities.filter((o) => o.stage === stageFilter)

  const aging = agingData?.agingSummary || {
    current: 0,
    overdue_1_30: 0,
    overdue_31_60: 0,
    overdue_60_plus: 0,
    paid: 0,
  }

  const totalAgingOutstanding = aging.current + aging.overdue_1_30 + aging.overdue_31_60 + aging.overdue_60_plus

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)] bg-[var(--accent-primary)]/10 px-2 py-0.5 rounded border border-[var(--accent-primary)]/20">
              Revenue Intelligence
            </span>
            <span className="text-xs text-[var(--text-tertiary)] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Transparent Stage-Weighted Model
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Revenue Forecasting & Cash Realization</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Weighted opportunity projections, committed pipeline, and aged accounts receivable.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/reports"
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--surface-hover)] hover:bg-[var(--surface-active)] text-[var(--text-secondary)] border border-[var(--border-subtle)] transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Full Reports & Export
          </Link>
          <Link
            to="/deals"
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/90 text-white shadow-sm transition-colors"
          >
            <Layers className="w-3.5 h-3.5" /> View Active Deals
          </Link>
        </div>
      </div>

      {/* Methodology notice */}
      <div className="bg-[var(--surface-raised)] border border-[var(--border-subtle)] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-semibold text-[var(--text-primary)]">Model Methodology: {forecastData?.methodology}</p>
          <p className="text-[var(--text-secondary)] leading-relaxed">{forecastData?.explanation}</p>
        </div>
      </div>

      {/* Top Level Metric KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 border-l-4 border-l-[var(--accent-primary)] bg-gradient-to-br from-[var(--surface-raised)] to-[var(--surface-base)]">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-medium">
            <span>Weighted Pipeline</span>
            <TrendingUp className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-2">
            {formatCurrency(summary.weightedForecast)}
          </div>
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            From {formatCurrency(summary.totalPipelineValue)} unweighted across {summary.activeOpportunityCount} deals
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-emerald-500 bg-gradient-to-br from-[var(--surface-raised)] to-[var(--surface-base)]">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-medium">
            <span>Commit Forecast</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-2">
            {formatCurrency(summary.commitForecast)}
          </div>
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            Deals with ≥70% confidence (Contract Sent / Closing)
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-indigo-500 bg-gradient-to-br from-[var(--surface-raised)] to-[var(--surface-base)]">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-medium">
            <span>Best-Case Pipeline</span>
            <DollarSign className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-2">
            {formatCurrency(summary.bestCaseForecast)}
          </div>
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            Deals with ≥30% confidence (Qualified and above)
          </p>
        </Card>

        <Card className="p-5 border-l-4 border-l-amber-500 bg-gradient-to-br from-[var(--surface-raised)] to-[var(--surface-base)]">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-medium">
            <span>Receivables (Aged AR)</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-2">
            {formatCurrency(summary.totalReceivable)}
          </div>
          <p className="text-xs text-[var(--text-tertiary)] mt-1">
            Invoiced awaiting cash realization (Collected: {formatCurrency(summary.totalCollected)})
          </p>
        </Card>
      </div>

      {/* Invoicing Aging Schedule */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Accounts Receivable Aging Schedule</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Outstanding invoice balances grouped by payment due delinquency.
            </p>
          </div>
          <Link
            to="/invoices"
            className="text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
          >
            Open Invoices Ledger <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        {totalAgingOutstanding === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-tertiary)]">
            No outstanding receivables. All invoices are fully collected or none are currently open.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Current (Not Due)</span>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">{formatCurrency(aging.current)}</div>
              <div className="mt-2 text-[10px] text-[var(--text-tertiary)]">
                {totalAgingOutstanding > 0 ? Math.round((aging.current / totalAgingOutstanding) * 100) : 0}% of outstanding AR
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">1 - 30 Days Overdue</span>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">{formatCurrency(aging.overdue_1_30)}</div>
              <div className="mt-2 text-[10px] text-[var(--text-tertiary)]">
                {totalAgingOutstanding > 0 ? Math.round((aging.overdue_1_30 / totalAgingOutstanding) * 100) : 0}% of outstanding AR
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
              <span className="text-xs font-semibold text-orange-400 uppercase tracking-wider">31 - 60 Days Overdue</span>
              <div className="text-xl font-bold text-[var(--text-primary)] mt-1">{formatCurrency(aging.overdue_31_60)}</div>
              <div className="mt-2 text-[10px] text-[var(--text-tertiary)]">
                {totalAgingOutstanding > 0 ? Math.round((aging.overdue_31_60 / totalAgingOutstanding) * 100) : 0}% of outstanding AR
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-rose-500/30 bg-rose-500/5">
              <span className="text-xs font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> 60+ Days Overdue
              </span>
              <div className="text-xl font-bold text-rose-400 mt-1">{formatCurrency(aging.overdue_60_plus)}</div>
              <div className="mt-2 text-[10px] text-[var(--text-tertiary)]">
                High collection risk. Immediate follow-up advised.
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Opportunity Breakdown Table */}
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Pipeline Probability Matrix</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Active opportunities with calculated stage weights and estimated close timelines.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--text-tertiary)]">Stage:</span>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="bg-[var(--surface-base)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[var(--accent-primary)]"
            >
              <option value="all">All Stages</option>
              <option value="lead">Lead (10%)</option>
              <option value="qualified">Qualified (30%)</option>
              <option value="proposal">Proposal (50%)</option>
              <option value="negotiation">Negotiation (70%)</option>
              <option value="closing">Closing (90%)</option>
            </select>
          </div>
        </div>

        {filteredOpps.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-tertiary)]">
            No active opportunities found matching the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-tertiary)] font-semibold uppercase tracking-wider">
                  <th className="pb-3 px-3">Opportunity</th>
                  <th className="pb-3 px-3">Company</th>
                  <th className="pb-3 px-3">Stage</th>
                  <th className="pb-3 px-3 text-right">Raw Value</th>
                  <th className="pb-3 px-3 text-center">Probability</th>
                  <th className="pb-3 px-3 text-right">Weighted Forecast</th>
                  <th className="pb-3 px-3">Est. Close Date</th>
                  <th className="pb-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--text-secondary)]">
                {filteredOpps.map((opp) => (
                  <tr key={opp.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                    <td className="py-3 px-3 font-semibold text-[var(--text-primary)]">
                      {opp.title}
                    </td>
                    <td className="py-3 px-3 text-[var(--text-tertiary)]">
                      {opp.company || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={opp.probability >= 0.7 ? 'success' : opp.probability >= 0.4 ? 'accent' : 'neutral'}>
                        {opp.stage.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-[var(--text-primary)]">
                      {formatCurrency(opp.value)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-semibold text-emerald-400">
                        {Math.round(opp.probability * 100)}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-400">
                      {formatCurrency(opp.weightedValue)}
                    </td>
                    <td className="py-3 px-3 text-[var(--text-tertiary)]">
                      {opp.closeDate ? (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(opp.closeDate).toLocaleDateString()}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <Link
                        to={`/deals?id=${opp.id}`}
                        className="text-xs text-[var(--accent-primary)] hover:underline inline-flex items-center gap-0.5"
                      >
                        Inspect <ChevronRight className="w-3 h-3" />
                      </Link>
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
