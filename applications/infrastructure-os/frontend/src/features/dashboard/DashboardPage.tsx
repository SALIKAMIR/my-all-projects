import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  EyeOff,
  FolderKanban,
  GripVertical,
  LayoutGrid,
  Printer,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, monthLabel, number, percent, titleCase } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { chartPalette, SERIES } from '@/lib/theme';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  ProgressBar,
  Spinner,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import { AXIS, ChartCard, ChartTooltip, GRID, Ring, compactAxis } from '@/components/charts';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useToast } from '@/components/ui/toast';

interface DashboardData {
  financeVisible: boolean;
  scope: { projectId: string | null; projectCount: number };
  kpis: Record<string, number>;
  statusBreakdown: { status: string; count: number }[];
  healthBreakdown: { health: string; count: number }[];
  budgetByProject: { id: string; code: string; name: string; budget: number; actual: number; progress: number }[];
  cashflow: { month: string; inflow: number; outflow: number }[];
  upcomingMilestones: { id: string; name: string; due_date: string; project_code: string; project_id: string }[];
  criticalRisks: { id: string; title: string; severity: string; status: string; project_code: string; project_id: string }[];
  pendingApprovals: { id: string; title: string; entity_type: string; project_code: string | null }[];
  materialShortages: { id: string; name: string; unit: string; reorder_level: string; on_hand: string }[];
  inspectionsByStatus: { status: string; count: number }[];
}

const WIDGETS = [
  { id: 'kpis', title: 'Portfolio position', span: 'xl:col-span-12' },
  { id: 'budget', title: 'Budget vs committed', span: 'xl:col-span-7' },
  { id: 'status', title: 'Project status mix', span: 'xl:col-span-5' },
  { id: 'cashflow', title: 'Cash flow', span: 'xl:col-span-7' },
  { id: 'milestones', title: 'Upcoming milestones', span: 'xl:col-span-5' },
  { id: 'risks', title: 'Critical risks', span: 'xl:col-span-4' },
  { id: 'approvals', title: 'Pending approvals', span: 'xl:col-span-4' },
  { id: 'shortages', title: 'Material shortages', span: 'xl:col-span-4' },
] as const;

type WidgetId = (typeof WIDGETS)[number]['id'];

const DEFAULT_LAYOUT: WidgetId[] = WIDGETS.map((widget) => widget.id);

const HEALTH_TONE: Record<string, { color: string; bar: 'positive' | 'warning' | 'danger' | 'accent' }> = {
  on_track: { color: '#32B77D', bar: 'positive' },
  at_risk: { color: '#F2942B', bar: 'warning' },
  critical: { color: '#F06A72', bar: 'danger' },
  not_assessed: { color: '#8EA2B7', bar: 'accent' },
};

function loadLayout(): WidgetId[] {
  try {
    const raw = localStorage.getItem('ess.dashboard.layout');
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as WidgetId[];
    const valid = parsed.filter((id) => DEFAULT_LAYOUT.includes(id));
    return [...valid, ...DEFAULT_LAYOUT.filter((id) => !valid.includes(id))];
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function DashboardPage() {
  const { me, has } = useAuth();
  const toast = useToast();
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [layout, setLayout] = useState<WidgetId[]>(loadLayout);
  const [hidden, setHidden] = useState<WidgetId[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('ess.dashboard.hidden') ?? '[]') as WidgetId[];
    } catch {
      return [];
    }
  });
  const [customising, setCustomising] = useState(false);
  const [dragging, setDragging] = useState<WidgetId | null>(null);

  const query = useQuery({
    queryKey: ['dashboard', projectId, from, to],
    queryFn: () => {
      const params = new URLSearchParams();
      if (projectId) params.set('projectId', projectId);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      return api.get<DashboardData>(`/api/analytics/dashboard?${params.toString()}`);
    },
  });

  const data = query.data;
  const palette = chartPalette();

  const persist = (next: WidgetId[], nextHidden: WidgetId[]) => {
    setLayout(next);
    setHidden(nextHidden);
    localStorage.setItem('ess.dashboard.layout', JSON.stringify(next));
    localStorage.setItem('ess.dashboard.hidden', JSON.stringify(nextHidden));
  };

  const resetLayout = () => {
    persist(DEFAULT_LAYOUT, []);
    toast.info('Dashboard layout reset');
  };

  const toggleHidden = (id: WidgetId) => {
    const nextHidden = hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
    persist(layout, nextHidden);
  };

  const move = (target: WidgetId) => {
    if (!dragging || dragging === target) return;
    const next = [...layout];
    const fromIndex = next.indexOf(dragging);
    const toIndex = next.indexOf(target);
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, dragging);
    persist(next, hidden);
    setDragging(null);
  };

  const exportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `essenziat-portfolio-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Portfolio data exported');
  };

  const visible = useMemo(() => layout.filter((id) => !hidden.includes(id)), [layout, hidden]);

  if (query.isLoading) return <Spinner label="Composing portfolio intelligence" />;
  if (query.error || !data) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        description={errorMessage(query.error)}
        action={<Button onClick={() => void query.refetch()}>Retry</Button>}
      />
    );
  }

  const kpis = data.kpis;
  const currencyCode = me?.company?.currency;
  const statusTotal = data.statusBreakdown.reduce((sum, entry) => sum + Number(entry.count), 0);
  const healthTotal = data.healthBreakdown.reduce((sum, entry) => sum + Number(entry.count), 0);
  const utilisation = kpis.totalBudget ? (kpis.actualExpenditure / kpis.totalBudget) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* ---------------------------------------------------------------- *
       * Command hero
       * ---------------------------------------------------------------- */}
      <section className="panel-glass hero-gradient surface-sheen relative overflow-hidden">
        <div className="relative z-10 flex flex-col gap-5 p-4 sm:p-5 lg:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="eyebrow">
                {me?.company?.name ?? 'Workspace'} ·{' '}
                {me?.memberships.find((membership) => membership.id === me.company?.id)?.roleName ?? 'Operator'}
              </p>
              <h1 className="mt-2 font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[32px]">
                <span className="text-gradient">Portfolio Command Center</span>
              </h1>
              <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-ink-muted">
                Delivery, cost, schedule and risk position across{' '}
                <span className="font-medium text-ink-soft">{number(data.scope.projectCount)} project(s)</span> in
                scope, computed from live workspace records.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[10.5px] text-ink-faint">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.045] px-2 py-0.5">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-approve text-approve" aria-hidden />
                  Live workspace
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.045] px-2 py-0.5">
                  <CheckCircle2 className="h-3 w-3 text-approve" /> {number(kpis.completedProjects)} completed
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.045] px-2 py-0.5">
                  <TrendingUp className="h-3 w-3 accent-text" /> {percent(kpis.progressAverage)} weighted progress
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 no-print">
              <ProjectPicker value={projectId} onChange={setProjectId} allowAll />
              <div className="flex items-center gap-1 rounded-lg border border-hairline-strong/70 bg-surface/60 px-1.5 py-1">
                <Input
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  className="h-6 w-[116px] border-0 bg-transparent px-1 text-[10.5px]"
                  aria-label="Filter from date"
                />
                <span className="text-ink-faint">→</span>
                <Input
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  className="h-6 w-[116px] border-0 bg-transparent px-1 text-[10.5px]"
                  aria-label="Filter to date"
                />
              </div>
              <Button variant={customising ? 'subtle' : 'secondary'} size="sm" onClick={() => setCustomising((value) => !value)}>
                <LayoutGrid className="h-3.5 w-3.5" /> Customise
              </Button>
              <Button variant="ghost" size="sm" onClick={resetLayout} aria-label="Reset dashboard layout">
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => window.print()} aria-label="Print dashboard">
                <Printer className="h-3.5 w-3.5" />
              </Button>
              <Button variant="secondary" size="sm" onClick={exportJson}>
                <Download className="h-3.5 w-3.5" /> Export
              </Button>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <HeroMetric
                label="Active projects"
                value={number(kpis.activeProjects)}
                hint={`${number(kpis.completedProjects)} completed`}
                icon={<FolderKanban className="h-4 w-4" />}
                color="#4B98FF"
              />
              <HeroMetric
                label="Delayed / at risk"
                value={number(kpis.delayedProjects)}
                hint={`${number(kpis.criticalRisks)} critical risk(s)`}
                icon={<ShieldAlert className="h-4 w-4" />}
                color={Number(kpis.delayedProjects) > 0 ? '#F06A72' : '#32B77D'}
              />
              {data.financeVisible ? (
                <>
                  <HeroMetric
                    label="Approved budget"
                    value={currency(kpis.totalBudget, currencyCode, true)}
                    hint={`${percent(utilisation)} committed`}
                    icon={<Wallet className="h-4 w-4" />}
                    color="#F2942B"
                  />
                  <HeroMetric
                    label="Outstanding receivables"
                    value={currency(kpis.outstandingReceivables, currencyCode, true)}
                    hint={`${currency(kpis.outstandingPayables, currencyCode, true)} payable`}
                    icon={<TrendingUp className="h-4 w-4" />}
                    color="#9376F5"
                  />
                </>
              ) : (
                <>
                  <HeroMetric
                    label="Average progress"
                    value={percent(kpis.progressAverage)}
                    hint="Weighted across visible projects"
                    icon={<TrendingUp className="h-4 w-4" />}
                    color="#1FC9BC"
                  />
                  <HeroMetric
                    label="Labour hours (30d)"
                    value={number(kpis.labourHours30d)}
                    hint={`${number(kpis.workers30d)} workers`}
                    icon={<ClipboardCheck className="h-4 w-4" />}
                    color="#F08A5D"
                  />
                </>
              )}
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.045] px-4 py-3 backdrop-blur">
              <Ring value={kpis.progressAverage} label="complete" size={112} thickness={8} />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <p className="text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">Open NCRs</p>
                  <p className="metric-value numeric text-lg font-semibold text-ink">
                    {number(kpis.openNcrs ?? 0)}
                  </p>
                  <p className="text-[10px] leading-relaxed text-ink-faint">
                    Quality records needing closure across the portfolio
                  </p>
                </div>
                <div>
                  <p className="text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">Budget utilisation</p>
                  <p className="metric-value numeric text-lg font-semibold text-ink">{percent(utilisation)}</p>
                  <ProgressBar
                    value={utilisation}
                    tone={utilisation > 95 ? 'danger' : utilisation > 80 ? 'warning' : 'positive'}
                    size="sm"
                  />
                </div>
                <p className="text-[10px] leading-relaxed text-ink-faint">
                  {number(kpis.overdueTasks ?? 0)} overdue task(s) · {number(kpis.openNcrs ?? 0)} open NCR(s)
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- *
       * Management attention
       * ---------------------------------------------------------------- */}
      <section aria-labelledby="attention-heading" className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="attention-heading" className="font-display text-[16px] font-semibold text-ink">
              Management attention
            </h2>
            <p className="text-[11px] text-ink-muted">Items recorded in the workspace that need a decision or an owner.</p>
          </div>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Overdue activities',
              value: number(kpis.overdueTasks ?? 0),
              to: '/schedule',
              hint: 'Tasks past their planned finish',
              tone: 'text-danger',
            },
            {
              label: 'Critical risks',
              value: number(kpis.criticalRisks),
              to: '/projects',
              hint: `${data.criticalRisks.length} open high/critical risk record(s)`,
              tone: 'text-amber',
            },
            {
              label: 'Pending approvals',
              value: number(kpis.pendingApprovals),
              to: '/approvals',
              hint: 'Awaiting a decision',
              tone: 'text-violet',
            },
            {
              label: 'Open NCRs',
              value: number(kpis.openNcrs ?? 0),
              to: '/quality',
              hint: `${data.materialShortages.length} material shortage(s) below reorder level`,
              tone: 'text-coral',
            },
          ].map((item) => (
            <Link key={item.label} to={item.to} className="panel card-hover flex items-start justify-between gap-3 p-3.5">
              <div className="min-w-0">
                <p className="text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">{item.label}</p>
                <p className={`metric-value numeric mt-1 text-[22px] font-semibold leading-none ${item.tone}`}>
                  {item.value}
                </p>
                <p className="mt-1 truncate text-[10px] text-ink-faint">{item.hint}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden />
            </Link>
          ))}
        </div>
      </section>

      {customising ? (
        <Card className="animate-fade-in p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] uppercase tracking-[0.16em] text-ink-muted">Visible widgets</p>
            <p className="text-[10.5px] text-ink-faint">Drag any panel header to reorder · saved to this browser profile</p>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WIDGETS.map((widget) => {
              const isHidden = hidden.includes(widget.id);
              return (
                <button
                  key={widget.id}
                  type="button"
                  onClick={() => toggleHidden(widget.id)}
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                    isHidden
                      ? 'border-hairline-strong/60 text-ink-faint hover:text-ink-muted'
                      : 'accent-border accent-soft-bg accent-text'
                  }`}
                  aria-pressed={!isHidden}
                >
                  {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {widget.title}
                </button>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* ---------------------------------------------------------------- *
       * Portfolio composition
       * ---------------------------------------------------------------- */}
      <section aria-labelledby="portfolio-heading" className="space-y-2.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="portfolio-heading" className="font-display text-[16px] font-semibold text-ink">
              Project performance
            </h2>
            <p className="text-[11px] text-ink-muted">Physical progress against approved budget for each project in scope.</p>
          </div>
          <Link to="/projects" className="inline-flex items-center gap-1 text-[11px] accent-text hover:underline">
            Open portfolio <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.budgetByProject.length ? (
            data.budgetByProject.map((project, index) => {
              const ratio = project.budget ? (project.actual / project.budget) * 100 : 0;
              const color = palette[index % palette.length];
              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="panel card-hover group relative overflow-hidden p-4"
                >
                  <span
                    className="absolute inset-x-0 top-0 h-[2px] opacity-80"
                    style={{ background: `linear-gradient(90deg, ${color}, transparent)` }}
                    aria-hidden
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color }}>
                        {project.code}
                      </p>
                      <h3 className="truncate text-[13px] font-medium text-ink group-hover:text-white">{project.name}</h3>
                    </div>
                    <span className="numeric rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-ink-soft">
                      {percent(project.progress)}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-ink-faint">
                      <span>Physical progress</span>
                      <span className="numeric">{percent(project.progress)}</span>
                    </div>
                    <ProgressBar value={project.progress} tone={ratio > 100 ? 'danger' : 'accent'} size="sm" />
                    <div className="flex items-center justify-between text-[10px] text-ink-faint">
                      <span>Budget utilisation</span>
                      <span className={`numeric ${ratio > 100 ? 'text-danger' : ratio > 85 ? 'text-amber' : 'text-approve'}`}>
                        {percent(ratio)}
                      </span>
                    </div>
                    <ProgressBar value={Math.min(100, ratio)} tone={ratio > 100 ? 'danger' : ratio > 85 ? 'warning' : 'positive'} size="sm" />
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-hairline/60 pt-2.5 text-[10.5px]">
                    <div>
                      <dt className="text-ink-faint">Approved</dt>
                      <dd className="numeric text-ink-soft">{currency(project.budget, currencyCode, true)}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">Committed</dt>
                      <dd className="numeric text-ink-soft">{currency(project.actual, currencyCode, true)}</dd>
                    </div>
                  </dl>
                </Link>
              );
            })
          ) : (
            <div className="md:col-span-2 xl:col-span-3">
              <EmptyState
                title="No projects in scope"
                description="Create a project or clear the project filter to see portfolio performance."
              />
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------------- *
       * Widget grid (reorderable / hideable)
       * ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
        {visible
          .filter((id) => id !== 'kpis')
          .map((id) => {
            const widget = WIDGETS.find((item) => item.id === id)!;
            const inner = (() => {
              if (id === 'budget') {
                return (
                  <ChartCard
                    title="Budget vs committed"
                    subtitle="Approved budget against recorded commitment, by project"
                    height={288}
                    empty={!data.budgetByProject.length}
                    emptyTitle="No budget data"
                    emptyDescription="Create a project with an approved budget to populate this chart."
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.budgetByProject} margin={{ top: 8, right: 8, bottom: 0, left: -6 }} barGap={3}>
                        <defs>
                          <linearGradient id="budgetBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#54708D" />
                            <stop offset="100%" stopColor="#2C3F53" />
                          </linearGradient>
                          <linearGradient id="commitBar" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={SERIES.actual} />
                            <stop offset="100%" stopColor={SERIES.planned} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="code" {...AXIS} />
                        <YAxis {...AXIS} tickFormatter={(value) => compactAxis(value as number)} width={64} />
                        <Tooltip
                          cursor={{ fill: 'rgba(75,152,255,0.05)' }}
                          content={<ChartTooltip valueFormatter={(value) => currency(value, currencyCode, true)} />}
                        />
                        <Bar dataKey="budget" name="Approved budget" fill="url(#budgetBar)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                        <Bar dataKey="actual" name="Committed" fill="url(#commitBar)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                );
              }

              if (id === 'status') {
                return (
                  <ChartCard
                    title="Project status mix"
                    subtitle="Portfolio distribution by lifecycle status"
                    height={288}
                    empty={!data.statusBreakdown.length}
                    emptyTitle="No projects yet"
                    emptyDescription="The status mix appears once projects exist in this workspace."
                  >
                    <div className="flex h-full flex-col">
                      <div className="relative min-h-0 flex-1">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.statusBreakdown}
                              dataKey="count"
                              nameKey="status"
                              innerRadius={58}
                              outerRadius={88}
                              paddingAngle={3}
                              cornerRadius={4}
                              stroke="rgba(10,17,25,0.9)"
                              strokeWidth={2}
                              isAnimationActive={false}
                            >
                              {data.statusBreakdown.map((entry, index) => (
                                <Cell key={entry.status} fill={palette[index % palette.length]} />
                              ))}
                            </Pie>
                            <Tooltip content={<ChartTooltip />} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="metric-value numeric text-2xl font-semibold text-ink">{statusTotal}</span>
                          <span className="text-[9.5px] uppercase tracking-[0.16em] text-ink-faint">Projects</span>
                        </div>
                      </div>
                      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pb-1">
                        {data.statusBreakdown.map((entry, index) => (
                          <li key={entry.status} className="flex items-center gap-1.5 text-[10.5px] text-ink-muted">
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ background: palette[index % palette.length] }}
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1 truncate">{titleCase(entry.status)}</span>
                            <span className="numeric text-ink-soft">{entry.count}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </ChartCard>
                );
              }

              if (id === 'cashflow') {
                return (
                  <ChartCard
                    title="Cash flow"
                    subtitle="Recorded inflows and outflows across the selected period"
                    height={288}
                    empty={!data.cashflow.length}
                    emptyTitle="No payments recorded"
                    emptyDescription="Cash flow appears after payments are recorded against invoices in this period."
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.cashflow} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
                        <defs>
                          <linearGradient id="inflowFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={SERIES.completed} stopOpacity={0.4} />
                            <stop offset="100%" stopColor={SERIES.completed} stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="outflowFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={SERIES.critical} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={SERIES.critical} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="month" {...AXIS} tickFormatter={(value) => monthLabel(value)} />
                        <YAxis {...AXIS} tickFormatter={(value) => compactAxis(value as number)} width={64} />
                        <Tooltip content={<ChartTooltip valueFormatter={(value) => currency(value, currencyCode, true)} />} />
                        <Area
                          type="monotone"
                          dataKey="inflow"
                          name="Inflow"
                          stroke={SERIES.completed}
                          strokeWidth={2}
                          fill="url(#inflowFill)"
                          dot={data.cashflow.length <= 2 ? { r: 3, strokeWidth: 0 } : false}
                          activeDot={{ r: 3.5, strokeWidth: 0 }}
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="outflow"
                          name="Outflow"
                          stroke={SERIES.critical}
                          strokeWidth={2}
                          fill="url(#outflowFill)"
                          dot={data.cashflow.length <= 2 ? { r: 3, strokeWidth: 0 } : false}
                          activeDot={{ r: 3.5, strokeWidth: 0 }}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartCard>
                );
              }

              if (id === 'milestones') {
                return (
                  <Card className="flex h-full flex-col overflow-hidden">
                    <PanelHeading title="Upcoming milestones" icon={<CalendarClock className="h-3.5 w-3.5" />} />
                    <div className="flex-1 p-3.5">
                      {data.upcomingMilestones.length ? (
                        <ul className="space-y-1.5">
                          {data.upcomingMilestones.map((milestone, index) => (
                            <li key={milestone.id}>
                              <Link
                                to={`/projects/${milestone.project_id}?tab=milestones`}
                                className="group flex items-center gap-2.5 rounded-lg border border-transparent px-2 py-2 transition-colors hover:border-hairline-strong/60 hover:bg-surface-hover/40"
                              >
                                <span
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold"
                                  style={{
                                    background: `${palette[index % palette.length]}1F`,
                                    color: palette[index % palette.length],
                                  }}
                                >
                                  {index + 1}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[11.5px] text-ink-soft">{milestone.name}</span>
                                  <span className="block text-[10px] text-ink-faint">
                                    {milestone.project_code} · due {date(milestone.due_date)}
                                  </span>
                                </span>
                                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-ink-faint transition-colors group-hover:accent-text" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyState title="No upcoming milestones" description="Milestones due in the future are listed here." />
                      )}
                    </div>
                  </Card>
                );
              }

              if (id === 'risks') {
                return (
                  <Card className="flex h-full flex-col overflow-hidden">
                    <PanelHeading
                      title="Critical risks"
                      icon={<AlertTriangle className="h-3.5 w-3.5 text-danger" />}
                      action={
                        <Link to="/projects" className="text-[10.5px] accent-text hover:underline">
                          Portfolio
                        </Link>
                      }
                    />
                    <div className="flex-1 space-y-1.5 p-3.5">
                      {data.criticalRisks.length ? (
                        data.criticalRisks.map((risk) => (
                          <div
                            key={risk.id}
                            className="rounded-lg border border-danger/25 bg-gradient-to-r from-danger/[0.09] to-transparent p-2.5"
                          >
                            <p className="text-[11.5px] text-ink-soft">{risk.title}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-ink-faint">
                              <span className="h-1.5 w-1.5 rounded-full bg-danger" aria-hidden />
                              {risk.project_code} · {titleCase(risk.severity)} severity
                            </p>
                          </div>
                        ))
                      ) : (
                        <EmptyState title="No critical risks" description="High and critical open risks surface here." />
                      )}
                    </div>
                  </Card>
                );
              }

              if (id === 'approvals') {
                return (
                  <Card className="flex h-full flex-col overflow-hidden">
                    <PanelHeading
                      title="Pending approvals"
                      icon={<ClipboardCheck className="h-3.5 w-3.5 text-amber" />}
                      action={
                        <Link to="/approvals" className="text-[10.5px] accent-text hover:underline">
                          Open
                        </Link>
                      }
                    />
                    <div className="flex-1 divide-y divide-hairline/50 p-1">
                      {data.pendingApprovals.length ? (
                        data.pendingApprovals.map((approval) => (
                          <div key={approval.id} className="flex items-center justify-between gap-2 px-2.5 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-[11.5px] text-ink-soft">{approval.title}</p>
                              <p className="text-[10px] text-ink-faint">
                                {approval.project_code ?? 'Company'} · {titleCase(approval.entity_type)}
                              </p>
                            </div>
                            <Badge tone="warning">Pending</Badge>
                          </div>
                        ))
                      ) : (
                        <div className="p-2.5">
                          <EmptyState title="No pending approvals" description="Approval requests needing a decision appear here." />
                        </div>
                      )}
                    </div>
                  </Card>
                );
              }

              return (
                <Card className="flex h-full flex-col overflow-hidden">
                  <PanelHeading
                    title="Material shortages"
                    icon={<Boxes className="h-3.5 w-3.5 text-coral" />}
                    action={
                      <Link to="/inventory" className="text-[10.5px] accent-text hover:underline">
                        Stock
                      </Link>
                    }
                  />
                  <div className="flex-1 divide-y divide-hairline/50 p-1">
                    {data.materialShortages.length ? (
                      data.materialShortages.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-[11.5px] text-ink-soft">{item.name}</p>
                            <p className="text-[10px] text-ink-faint">
                              {number(item.on_hand)} {item.unit} on hand · reorder at {number(item.reorder_level)}
                            </p>
                          </div>
                          <StatusBadge status="overdue" />
                        </div>
                      ))
                    ) : (
                      <div className="p-2.5">
                        <EmptyState title="Stock levels healthy" description="No material is below its reorder threshold." />
                      </div>
                    )}
                  </div>
                </Card>
              );
            })();

            return (
              <section
                key={id}
                draggable={customising}
                onDragStart={() => setDragging(id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => move(id)}
                className={`${widget.span} min-w-0 ${customising ? 'cursor-grab active:cursor-grabbing' : ''}`}
                aria-label={widget.title}
              >
                {customising ? (
                  <div className="mb-1 flex items-center gap-1 text-[9.5px] uppercase tracking-[0.14em] text-ink-faint">
                    <GripVertical className="h-3 w-3" /> drag to reorder
                  </div>
                ) : null}
                {inner}
              </section>
            );
          })}
      </div>

      {/* ---------------------------------------------------------------- *
       * Health + inspection telemetry
       * ---------------------------------------------------------------- */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[13px] font-semibold text-ink">Project health</h2>
              <p className="text-[11px] text-ink-muted">Assessed delivery health distribution</p>
            </div>
            <span className="numeric rounded-md border border-hairline/70 bg-surface/60 px-2 py-1 text-[11px] text-ink-soft">
              {healthTotal} projects
            </span>
          </div>
          <div className="mt-3 space-y-3">
            {data.healthBreakdown.length ? (
              data.healthBreakdown.map((entry) => {
                const tone = HEALTH_TONE[entry.health] ?? HEALTH_TONE.not_assessed;
                return (
                  <div key={entry.health}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-ink-soft">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone.color }} aria-hidden />
                        {titleCase(entry.health)}
                      </span>
                      <span className="numeric text-ink-faint">
                        {entry.count} · {percent((entry.count / Math.max(1, healthTotal)) * 100, 0)}
                      </span>
                    </div>
                    <ProgressBar value={(entry.count / Math.max(1, healthTotal)) * 100} tone={tone.bar} size="sm" />
                  </div>
                );
              })
            ) : (
              <p className="text-[11px] text-ink-muted">No projects in scope.</p>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <CalendarClock className="h-4 w-4 accent-text" /> Inspection pipeline
              </h2>
              <p className="text-[11px] text-ink-muted">Quality inspections by current status</p>
            </div>
            <Link to="/quality" className="text-[10.5px] accent-text hover:underline">
              Quality
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {data.inspectionsByStatus.length ? (
              data.inspectionsByStatus.map((entry, index) => (
                <div
                  key={entry.status}
                  className="rounded-lg border border-hairline/70 bg-surface/40 px-2.5 py-2"
                  style={{ borderLeft: `2px solid ${palette[index % palette.length]}` }}
                >
                  <p className="truncate text-[9.5px] uppercase tracking-[0.12em] text-ink-faint">{titleCase(entry.status)}</p>
                  <p className="numeric metric-value text-lg text-ink-soft">{entry.count}</p>
                </div>
              ))
            ) : (
              <p className="col-span-full text-[11px] text-ink-muted">No inspections recorded for this scope.</p>
            )}
          </div>
          <p className="mt-4 border-t border-hairline/60 pt-2.5 text-[10px] leading-relaxed text-ink-faint">
            Metrics are computed from stored records. Financial visibility is restricted at the API layer for client
            roles — no synthetic data is shown.
          </p>
        </Card>
      </div>
    </div>
  );
}

function HeroMetric({
  label,
  value,
  hint,
  icon,
  color,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.045] px-3.5 py-3 backdrop-blur transition-colors hover:border-white/20 hover:bg-white/[0.065]">
      <span
        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-30"
        style={{ background: color }}
        aria-hidden
      />
      <div className="flex items-center justify-between gap-2">
        <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{label}</p>
        <span style={{ color }}>{icon}</span>
      </div>
      <p className="metric-value numeric mt-1.5 text-[22px] font-semibold leading-none text-ink">{value}</p>
      <p className="mt-1 truncate text-[10px] text-ink-faint">{hint}</p>
    </div>
  );
}

function PanelHeading({
  title,
  icon,
  action,
}: {
  title: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-hairline/70 px-4 py-3">
      <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        {icon}
        {title}
      </h2>
      {action}
    </header>
  );
}
