import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  CreditCard,
  DollarSign,
  Filter,
  Percent,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { AreaChart, ConversionFunnel, StageBars } from '../components/charts'
import { Badge, Button, Card, Checkbox, CompanyMark, Skeleton, useToast } from '../components/ui'
import { api, useApiMutation, useMe, useOverview } from '../lib/api'
import { cx } from '../lib/cx'
import { dueLabel, money } from '../lib/format'
import { DEAL_STAGES, type AutomationRunResponse } from '@shared/types'

const stageTone: Record<string, string> = {
  lead: '#94A3B8',
  qualified: '#818CF8',
  proposal: '#2563EB',
  negotiation: '#7C3AED',
  won: '#10B981',
  lost: '#EF4444',
}

export function Overview() {
  const [dateRange, setDateRange] = useState<'30d' | '90d' | 'ytd' | '12m'>('30d')
  const { data, isLoading } = useOverview(dateRange)
  const { data: me } = useMe()
  const toast = useToast()
  const [runningAutomation, setRunningAutomation] = useState(false)
  const toggle = useApiMutation((input: { id: string; done: boolean }) => api(`/tasks/${input.id}`, { method: 'PATCH', json: { done: input.done } }), ['overview', 'tasks'])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const first = me?.user.name?.split(' ')[0]

  const runAutomations = async () => {
    setRunningAutomation(true)
    try {
      const res = await api<AutomationRunResponse>('/ai/run-automations', { method: 'POST' })
      toast(
        `Automations executed: ${res.automatedTasksCreated} smart follow-ups scheduled for stagnant deals.`,
        'success',
      )
    } catch {
      toast('Failed to run background automations', 'danger')
    } finally {
      setRunningAutomation(false)
    }
  }

  const kpis = data
    ? [
        {
          label: 'Total Active Pipeline',
          value: money(data.kpis.pipelineValue),
          hint: `${data.kpis.openDeals} active opportunities`,
          icon: DollarSign,
          tone: 'text-blue-400',
          bg: 'bg-blue-500/15',
        },
        {
          label: 'Weighted Pipeline Value',
          value: money(data.kpis.weightedPipelineValue),
          hint: 'Probability-weighted probability',
          icon: BarChart3,
          tone: 'text-purple-400',
          bg: 'bg-purple-500/15',
        },
        {
          label: 'Won Revenue (This Month)',
          value: money(data.kpis.wonThisMonth),
          delta: data.kpis.wonLastMonth ? Math.round(((data.kpis.wonThisMonth - data.kpis.wonLastMonth) / data.kpis.wonLastMonth) * 100) : undefined,
          hint: data.kpis.wonLastMonth ? 'vs last month' : `Quarter: ${money(data.kpis.wonThisQuarter)}`,
          icon: TrendingUp,
          tone: 'text-emerald-400',
          bg: 'bg-emerald-500/15',
        },
        {
          label: 'Cash Collected & Receipts',
          value: money(data.kpis.totalCollected),
          hint: `Invoiced: ${money(data.kpis.totalInvoiced)} (${money(data.kpis.outstandingInvoices)} due)`,
          icon: CreditCard,
          tone: 'text-amber-400',
          bg: 'bg-amber-500/15',
        },
        {
          label: 'Win Rate & Deal Size',
          value: `${data.kpis.winRate}%`,
          hint: `Avg deal size: ${money(data.kpis.averageDealSize)}`,
          icon: Percent,
          tone: 'text-cyan-400',
          bg: 'bg-cyan-500/15',
        },
        {
          label: 'Tasks & Scheduled Follow-ups',
          value: String(data.kpis.tasksDue),
          hint: `${data.kpis.newContacts} new contacts in period`,
          icon: CheckCircle2,
          tone: 'text-slate-300',
          bg: 'bg-white/10',
        },
      ]
    : []

  const funnelStages = (data?.stageTotals ?? []).map((st) => {
    const totalDeals = Math.max(1, (data?.stageTotals ?? []).reduce((sum, s) => sum + s.count, 0))
    return {
      stage: DEAL_STAGES.find((d) => d.key === st.stage)?.label ?? st.stage,
      count: st.count,
      value: st.value,
      convRate: Math.round((st.count / totalDeals) * 100),
      color: stageTone[st.stage] || '#2563EB',
    }
  })

  return (
    <div className="mx-auto max-w-[1440px] p-5 lg:p-7 space-y-6">
      {/* Executive Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight text-white">
              {greeting}{first ? `, ${first}` : ''}
            </h1>
            <Badge tone="accent">Enterprise Revenue OS</Badge>
          </div>
          <p className="mt-1 text-[13px] text-[#94A3B8]">
            Real-time pipeline analytics, stage velocity, lead-to-cash realization, and revenue operations.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" size="sm" loading={runningAutomation} onClick={runAutomations}>
            <Cpu className="size-3.5 text-[#3B82F6]" />
            Run Background Automations
          </Button>

          <div className="flex items-center gap-1 rounded-[6px] border border-white/10 bg-[#0E1424] p-0.5">
            <Filter className="ml-2 size-3 text-[#64748B]" />
            {(
              [
                ['30d', '30 Days'],
                ['90d', 'Quarter (90d)'],
                ['ytd', 'Year to Date'],
                ['12m', '12 Months'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDateRange(key)}
                className={cx(
                  'rounded-[4px] px-2 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer',
                  dateRange === key
                    ? 'bg-[#2563EB] text-white shadow-subtle'
                    : 'text-[#94A3B8] hover:text-white',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Ribbon (6 Essential Metrics) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-[8px]" />)
          : kpis.map((kpi) => {
              const Icon = kpi.icon
              return (
                <Card key={kpi.label} className="p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium text-[#94A3B8] truncate">{kpi.label}</span>
                    <span className={cx('grid size-6.5 place-items-center rounded-[5px]', kpi.bg, kpi.tone)}>
                      <Icon className="size-3.5" />
                    </span>
                  </div>

                  <div className="mt-2">
                    <div className="text-[20px] font-bold tracking-tight text-white">{kpi.value}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                      {kpi.delta !== undefined && (
                        <span className={cx('inline-flex items-center font-bold', kpi.delta >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]')}>
                          {kpi.delta >= 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
                          {Math.abs(kpi.delta)}%
                        </span>
                      )}
                      <span className="truncate">{kpi.hint}</span>
                    </div>
                  </div>
                </Card>
              )
            })}
      </div>

      {/* Main Charts Row: Revenue Velocity & Pipeline Distribution */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-[14.5px] font-bold text-white flex items-center gap-2">
                Revenue Velocity & Realized Sales
                <Badge tone="success">Won: {money(data?.kpis.wonAllTime ?? 0)} All-Time</Badge>
              </h2>
              <p className="text-[12px] text-[#94A3B8]">Historical monthly closed-won performance</p>
            </div>
            <Link to="/forecast" className="text-[12px] font-semibold text-[#3B82F6] hover:underline flex items-center gap-1">
              View Forecast &rarr;
            </Link>
          </div>
          <div className="mt-4">
            {data ? <AreaChart data={data.revenueSeries} height={210} /> : <Skeleton className="h-[210px]" />}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-[14.5px] font-bold text-white">Pipeline by Stage</h2>
              <p className="text-[12px] text-[#94A3B8]">Live opportunity stage weighting</p>
            </div>
            <Link to="/deals" className="text-[12px] font-semibold text-[#3B82F6] hover:underline">
              Kanban Board
            </Link>
          </div>
          <div className="mt-4">
            {data ? (
              <StageBars
                data={data.stageTotals.map((s) => ({
                  label: DEAL_STAGES.find((d) => d.key === s.stage)?.label ?? s.stage,
                  value: s.value,
                  count: s.count,
                  tone: stageTone[s.stage] ?? '#2563EB',
                }))}
              />
            ) : (
              <Skeleton className="h-[200px]" />
            )}
          </div>
        </Card>
      </div>

      {/* Secondary Row: Conversion Funnel, Top Accounts & Operational Tasks */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Conversion Funnel */}
        <Card className="p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-[14.5px] font-bold text-white">Sales Conversion Funnel</h2>
              <p className="text-[12px] text-[#94A3B8]">Lead to closed opportunity velocity</p>
            </div>
          </div>
          <div className="mt-4">
            {isLoading ? <Skeleton className="h-[200px]" /> : <ConversionFunnel stages={funnelStages} />}
          </div>
        </Card>

        {/* Top Accounts & Enterprise Customers (FIXED: Real Aggregations!) */}
        <Card className="p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-[14.5px] font-bold text-white">Top Accounts by Pipeline</h2>
              <p className="text-[12px] text-[#94A3B8]">Key accounts with active deal value</p>
            </div>
            <Link to="/companies" className="text-[12px] font-semibold text-[#3B82F6] hover:underline">
              All Companies
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-white/5">
            {data?.topCompanies.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyMark name={c.name} hue={c.hue} size={28} />
                  <div className="min-w-0">
                    <Link to={`/companies/${c.id}`} className="truncate text-[13px] font-semibold text-white hover:text-[#3B82F6]">
                      {c.name}
                    </Link>
                    <p className="text-[11px] text-[#64748B]">{c.dealCount ? `${c.dealCount} active opportunities` : 'Account'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[13px] font-bold text-white tabular-nums">{money(c.openValue)}</span>
                  <span className="block text-[10.5px] text-[#94A3B8]">pipeline</span>
                </div>
              </li>
            ))}
            {data && data.topCompanies.length === 0 && (
              <li className="py-8 text-center text-[#64748B] text-[12.5px]">No active account deal pipelines recorded.</li>
            )}
          </ul>
        </Card>

        {/* Upcoming Tasks & Follow-ups */}
        <Card className="p-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-[14.5px] font-bold text-white">Priority Follow-ups & Tasks</h2>
              <p className="text-[12px] text-[#94A3B8]">Due and scheduled action items</p>
            </div>
            <Link to="/tasks" className="text-[12px] font-semibold text-[#3B82F6] hover:underline">
              Manage Tasks
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-white/5">
            {data?.upcomingTasks.map((t) => {
              const due = dueLabel(t.dueAt)
              return (
                <li key={t.id} className="flex items-center gap-2.5 py-2.5">
                  <Checkbox
                    aria-label={`Complete ${t.title}`}
                    checked={Boolean(t.doneAt)}
                    onChange={(e) => toggle.mutate({ id: t.id, done: e.target.checked })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={cx('truncate text-[13px] font-medium text-white', Boolean(t.doneAt) && 'line-through text-[#64748B]')}>
                      {t.title}
                    </p>
                    {(t.contactName || t.dealTitle) && (
                      <p className="truncate text-[11px] text-[#64748B]">{t.contactName ?? t.dealTitle}</p>
                    )}
                  </div>
                  <Badge tone={due.tone === 'danger' ? 'danger' : due.tone === 'warning' ? 'warning' : 'neutral'}>
                    {due.label}
                  </Badge>
                </li>
              )
            })}
            {data && data.upcomingTasks.length === 0 && (
              <li className="flex flex-col items-center py-8 text-center text-[#64748B]">
                <CheckCircle2 className="size-6 text-[#10B981]" />
                <p className="mt-2 text-[13px] font-semibold text-white">All caught up</p>
                <p className="text-[11.5px]">No pending follow-ups required right now.</p>
              </li>
            )}
          </ul>
        </Card>
      </div>
    </div>
  )
}
