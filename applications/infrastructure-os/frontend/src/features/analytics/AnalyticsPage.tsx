import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, ClipboardCheck, FolderKanban, TimerReset, TrendingUp } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, monthLabel, number, percent, titleCase } from '@/lib/format';
import { chartPalette, SERIES } from '@/lib/theme';
import {
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Select,
  Spinner,
  StatCard,
} from '@/components/ui/primitives';
import { AXIS, ChartCard, ChartTooltip, GRID, Ring, compactAxis } from '@/components/charts';
import { DataTable } from '@/components/ui/table';
import { ProjectPicker } from '@/components/ProjectPicker';

interface DashboardData {
  financeVisible: boolean;
  kpis: Record<string, number>;
  statusBreakdown: { status: string; count: number }[];
  healthBreakdown: { health: string; count: number }[];
  budgetByProject: { id: string; code: string; name: string; budget: number; actual: number; progress: number }[];
  cashflow: { month: string; inflow: number; outflow: number }[];
  inspectionsByStatus: { status: string; count: number }[];
}

export function AnalyticsPage() {
  const [projectId, setProjectId] = useState('');
  const [window, setWindow] = useState('6');

  const from = useMemo(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - Number(window));
    return date.toISOString().slice(0, 10);
  }, [window]);

  const data = useQuery({
    queryKey: ['analytics', projectId, window],
    queryFn: () =>
      api.get<DashboardData>(
        `/api/analytics/dashboard?${projectId ? `projectId=${projectId}&` : ''}from=${from}`,
      ),
  });

  const palette = chartPalette();

  if (data.isLoading) return <Spinner label="Composing analytics" />;
  if (data.error || !data.data) {
    return (
      <EmptyState
        title="Analytics unavailable"
        description={errorMessage(data.error)}
        action={<Button onClick={() => void data.refetch()}>Retry</Button>}
      />
    );
  }

  const kpis = data.data.kpis;
  const projects = data.data.budgetByProject;
  const totalBudget = projects.reduce((sum, row) => sum + Number(row.budget || 0), 0);
  const totalCommitted = projects.reduce((sum, row) => sum + Number(row.actual || 0), 0);
  const utilisation = totalBudget ? (totalCommitted / totalBudget) * 100 : 0;
  const variance = totalBudget - totalCommitted;

  const inspectionTotal = data.data.inspectionsByStatus.reduce((sum, entry) => sum + Number(entry.count), 0);
  const passed = data.data.inspectionsByStatus
    .filter((entry) => ['pass', 'passed', 'approved', 'closed'].includes(entry.status.toLowerCase()))
    .reduce((sum, entry) => sum + Number(entry.count), 0);
  const passRate = inspectionTotal ? (passed / inspectionTotal) * 100 : null;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Finance & Controls · Intelligence"
        title="Portfolio Analytics"
        description="Delivery, cost and quality signals computed from stored records — every series is traceable to workspace data."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={setProjectId} allowAll />
            <Select value={window} onChange={(event) => setWindow(event.target.value)} className="w-auto min-w-[140px]">
              <option value="3">Last 3 months</option>
              <option value="6">Last 6 months</option>
              <option value="12">Last 12 months</option>
            </Select>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active projects"
          value={number(kpis.activeProjects)}
          hint={`${number(kpis.completedProjects)} completed`}
          icon={<FolderKanban className="h-3.5 w-3.5" />}
          accent="#4B98FF"
        />
        <StatCard
          label="Average progress"
          value={percent(kpis.progressAverage)}
          hint="Weighted physical completion"
          tone="positive"
          icon={<TrendingUp className="h-3.5 w-3.5" />}
        />
        <StatCard
          label="Overdue tasks"
          value={number(kpis.overdueTasks)}
          tone={kpis.overdueTasks > 0 ? 'danger' : 'default'}
          hint="Past planned finish date"
          icon={<TimerReset className="h-3.5 w-3.5" />}
          accent="#F06A72"
        />
        <StatCard
          label="Schedule performance"
          value={percent(kpis.schedulePerformance ?? 0)}
          hint="Completed tasks against plan"
          icon={<Activity className="h-3.5 w-3.5" />}
          accent="#9376F5"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="panel flex items-center gap-4 p-4">
          <Ring value={kpis.progressAverage} label="delivery" size={104} thickness={7} />
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">Delivery position</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
              Weighted physical progress across {number(kpis.activeProjects)} active project(s).
            </p>
            <p className="mt-2 text-[10px] text-ink-faint">{number(kpis.overdueTasks)} task(s) behind schedule.</p>
          </div>
        </div>

        <div className="panel flex items-center gap-4 p-4">
          <Ring
            value={Math.min(100, utilisation)}
            label="budget"
            size={104}
            thickness={7}
            tone={utilisation > 95 ? SERIES.critical : utilisation > 80 ? SERIES.delayed : SERIES.completed}
          />
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">Cost commitment</p>
            <p className="numeric mt-1 text-[12px] text-ink-soft">
              {currency(totalCommitted, 'INR', true)} committed of {currency(totalBudget, 'INR', true)}
            </p>
            <p className={`mt-2 text-[10px] ${variance < 0 ? 'text-danger' : 'text-approve'}`}>
              {variance < 0 ? 'Over budget by ' : 'Headroom '}
              {currency(Math.abs(variance), 'INR', true)}
            </p>
          </div>
        </div>

        <div className="panel flex items-center gap-4 p-4">
          <Ring
            value={passRate ?? 0}
            label="quality"
            size={104}
            thickness={7}
            tone={passRate === null ? '#8EA2B7' : passRate >= 80 ? SERIES.completed : SERIES.delayed}
            sublabel={passRate === null ? 'not recorded' : undefined}
          />
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.14em] text-ink-faint">Inspection outcomes</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
              {inspectionTotal ? `${passed} of ${inspectionTotal} inspections in a passing state.` : 'No inspections recorded in this scope.'}
            </p>
            <p className="mt-2 flex items-center gap-1 text-[10px] text-ink-faint">
              <ClipboardCheck className="h-3 w-3" /> Derived from inspection status records
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-2">
        <ChartCard
          title="Budget vs committed"
          subtitle="Approved budget against recorded commitment"
          height={290}
          empty={!projects.length}
          emptyTitle="No budget data"
          emptyDescription="Projects with an approved budget appear here."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={projects} margin={{ top: 8, right: 8, bottom: 0, left: -6 }} barGap={3}>
              <defs>
                <linearGradient id="analyticsBudget" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#54708D" />
                  <stop offset="100%" stopColor="#2C3F53" />
                </linearGradient>
                <linearGradient id="analyticsCommit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES.actual} />
                  <stop offset="100%" stopColor={SERIES.planned} />
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="code" {...AXIS} />
              <YAxis {...AXIS} tickFormatter={(value) => compactAxis(value as number)} width={64} />
              <Tooltip
                cursor={{ fill: 'rgba(75,152,255,0.05)' }}
                content={<ChartTooltip valueFormatter={(value) => currency(value, 'INR', true)} />}
              />
              <Bar dataKey="budget" name="Budget" fill="url(#analyticsBudget)" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
              <Bar dataKey="actual" name="Committed" fill="url(#analyticsCommit)" radius={[4, 4, 0, 0]} maxBarSize={30} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Cash flow trajectory"
          subtitle="Inflows and outflows recorded in the selected period"
          height={290}
          empty={!data.data.cashflow.length}
          emptyTitle="No payments in range"
          emptyDescription="Widen the period or record payments against invoices."
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.data.cashflow} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
              <defs>
                <linearGradient id="analyticsIn" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES.completed} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={SERIES.completed} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="analyticsOut" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES.critical} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={SERIES.critical} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="month" {...AXIS} tickFormatter={(value) => monthLabel(value)} />
              <YAxis {...AXIS} tickFormatter={(value) => compactAxis(value as number)} width={64} />
              <Tooltip content={<ChartTooltip valueFormatter={(value) => currency(value, 'INR', true)} />} />
              <Area
                type="monotone"
                dataKey="inflow"
                name="Inflow"
                stroke={SERIES.completed}
                strokeWidth={2}
                fill="url(#analyticsIn)"
                dot={data.data.cashflow.length <= 2 ? { r: 3, strokeWidth: 0 } : false}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="outflow"
                name="Outflow"
                stroke={SERIES.critical}
                strokeWidth={2}
                fill="url(#analyticsOut)"
                dot={data.data.cashflow.length <= 2 ? { r: 3, strokeWidth: 0 } : false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Project health"
          subtitle="Assessed delivery health distribution"
          height={260}
          empty={!data.data.healthBreakdown.length}
          emptyTitle="No health data"
          emptyDescription="Assess project health from the project overview."
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.data.healthBreakdown}
                dataKey="count"
                nameKey="health"
                innerRadius={56}
                outerRadius={86}
                paddingAngle={3}
                cornerRadius={4}
                stroke="rgba(10,17,25,0.9)"
                strokeWidth={2}
                isAnimationActive={false}
              >
                {data.data.healthBreakdown.map((entry, index) => (
                  <Cell key={entry.health} fill={palette[index % palette.length]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <ul className="pointer-events-none absolute bottom-3 left-0 right-0 flex flex-wrap justify-center gap-x-3 gap-y-1">
            {data.data.healthBreakdown.map((entry, index) => (
              <li key={entry.health} className="flex items-center gap-1 text-[10px] text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: palette[index % palette.length] }} aria-hidden />
                {titleCase(entry.health)}
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard
          title="Inspection outcomes"
          subtitle="Quality inspections by status"
          height={260}
          empty={!data.data.inspectionsByStatus.length}
          emptyTitle="No inspections"
          emptyDescription="Scheduled and completed inspections appear here."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.data.inspectionsByStatus} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
              <CartesianGrid {...GRID} horizontal={false} vertical />
              <XAxis type="number" {...AXIS} allowDecimals={false} />
              <YAxis
                dataKey="status"
                type="category"
                {...AXIS}
                width={86}
                tickFormatter={(value) => titleCase(String(value))}
              />
              <Tooltip cursor={{ fill: 'rgba(75,152,255,0.05)' }} content={<ChartTooltip />} />
              <Bar dataKey="count" name="Inspections" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
                {data.data.inspectionsByStatus.map((entry, index) => (
                  <Cell key={entry.status} fill={palette[index % palette.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <section className="panel overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/70 px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">Project cost comparison</h2>
            <p className="text-[11px] text-ink-muted">Committed cost as a share of approved budget, with delivery progress.</p>
          </div>
          <Badge tone="info">{projects.length} projects</Badge>
        </header>
        <DataTable
          columns={[
            { key: 'code', label: 'Code' },
            { key: 'name', label: 'Project' },
            { key: 'budget', label: 'Budget', align: 'right', render: (row) => currency(row.budget, 'INR', true) },
            { key: 'actual', label: 'Committed', align: 'right', render: (row) => currency(row.actual, 'INR', true) },
            {
              key: 'utilisation',
              label: 'Utilisation',
              align: 'right',
              render: (row) => {
                const ratio = row.budget ? (row.actual / row.budget) * 100 : 0;
                return (
                  <div className="flex items-center justify-end gap-2">
                    <div className="hidden w-20 sm:block">
                      <div className="h-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, ratio)}%`,
                            background: ratio > 100 ? SERIES.critical : ratio > 85 ? SERIES.delayed : SERIES.completed,
                          }}
                        />
                      </div>
                    </div>
                    <Badge tone={ratio > 100 ? 'danger' : ratio > 85 ? 'warning' : 'positive'}>{percent(ratio)}</Badge>
                  </div>
                );
              },
            },
            { key: 'progress', label: 'Progress', align: 'right', render: (row) => percent(row.progress) },
          ]}
          rows={projects.map((row) => ({ ...row, id: row.id }))}
          empty="No projects to compare."
        />
      </section>
      <p className="text-[10.5px] leading-relaxed text-ink-faint">
        Financial metrics are hidden for client accounts. Charts render only from records returned by the API; empty
        states mean no records exist for the selected scope, not that values were replaced.
      </p>
    </div>
  );
}
