import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  ChartNoAxesCombined,
  CircleAlert,
  IndianRupee,
  Layers,
  Users,
  Wallet,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, number, percent } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { useProjects } from '@/components/ProjectPicker';
import { EmptyState, Spinner } from '@/components/ui/primitives';
import './platinum.css';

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

interface StudioModel {
  id: string;
  name: string;
  projectId: string | null;
  updatedAt: string;
}

const STATUS_COLORS = ['#9fc6e8', '#7ee0a8', '#f0be6e', '#f48c84', '#a9b6c4'];

const axis = { stroke: '#54616e', fontSize: 9.5, tickLine: false, axisLine: false } as const;

function Ring({ value, size = 132 }: { value: number; size?: number }) {
  const radius = size / 2 - 9;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="plat-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={9} />
        <defs>
          <linearGradient id="plat-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7fa9cf" />
            <stop offset="55%" stopColor="#f4f9ff" />
            <stop offset="100%" stopColor="#9db8cf" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#plat-ring-grad)"
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.22,1,0.36,1)', filter: 'drop-shadow(0 0 6px rgba(170,205,235,0.55))' }}
        />
      </svg>
      <div className="plat-ring-center">
        <strong>{Math.round(clamped)}%</strong>
        <span>progress</span>
      </div>
    </div>
  );
}

export function PlatinumDashboardPage() {
  const { me } = useAuth();
  const { data: projectsData } = useProjects();
  const projects = projectsData?.projects ?? [];

  const query = useQuery({
    queryKey: ['platinum-dashboard'],
    queryFn: () => api.get<DashboardData>('/api/analytics/dashboard'),
  });

  const modelsQuery = useQuery({
    queryKey: ['studio-models', 'all'],
    queryFn: () => api.get<{ models: StudioModel[] }>('/api/studio/models'),
    staleTime: 30_000,
  });

  const data = query.data;
  const kpis = data?.kpis ?? {};
  const code = me?.company?.currency ?? 'INR';
  const utilisation = kpis.totalBudget ? (kpis.actualExpenditure / kpis.totalBudget) * 100 : 0;
  const progress = kpis.progressAverage ?? 0;

  const cashflow = useMemo(
    () =>
      (data?.cashflow ?? []).map((row) => ({
        ...row,
        label: new Date(`${row.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      })),
    [data?.cashflow],
  );

  const budgetChart = useMemo(
    () => (data?.budgetByProject ?? []).slice(0, 6).map((row) => ({ ...row, spent: row.actual })),
    [data?.budgetByProject],
  );

  const statusTotal = (data?.statusBreakdown ?? []).reduce((sum, row) => sum + Number(row.count), 0);

  if (query.isLoading) return <Spinner label="Assembling portfolio intelligence" />;
  if (query.error || !data) {
    return (
      <div className="plat">
        <EmptyState title="Dashboard unavailable" description={errorMessage(query.error)} />
      </div>
    );
  }

  const models = modelsQuery.data?.models ?? [];

  return (
    <div className="plat">
      <div className="plat-topline">
        <div>
          <div className="plat-eyebrow">
            <span className="dot" /> {me?.company?.name ?? 'Workspace'} · live workspace
          </div>
          <h1 className="plat-title">Infrastructure Command Center</h1>
          <p className="plat-sub">
            Build, model, price and deliver in one place. {number(data.scope.projectCount)} project(s) in scope, with
            quantities, materials and cost pulled from live records.
          </p>
        </div>
        <div className="plat-tools">
          <Link to="/projects" className="plat-btn">
            All projects
          </Link>
          <Link to="/studio" className="plat-btn plat-btn-primary">
            Open Building Studio →
          </Link>
        </div>
      </div>

      <section className="plat-hero">
        <div>
          <div className="plat-hero-label">Portfolio value under management</div>
          <div className="plat-hero-value">
            {currency(kpis.totalBudget ?? 0, code, true)}
            <small>{code}</small>
          </div>
          <div className="plat-hero-meta">
            <span className="plat-chip">
              <Wallet size={11} /> Committed <strong>{currency(kpis.actualExpenditure ?? 0, code, true)}</strong>
            </span>
            <span className={`plat-chip ${utilisation > 100 ? 'is-warn' : 'is-good'}`}>
              <Activity size={11} /> {percent(utilisation)} of budget used
            </span>
            <span className="plat-chip">
              <CircleAlert size={11} /> <strong>{number(kpis.criticalRisks ?? 0)}</strong> critical risks
            </span>
          </div>
          <div className="plat-bar" aria-label="Budget utilisation">
            <span style={{ width: `${Math.min(100, utilisation)}%` }} />
          </div>
          <div className="plat-hero-side" style={{ marginTop: 14 }}>
            <div>
              <span>Receivables outstanding</span>
              <strong>{currency(kpis.outstandingReceivables ?? 0, code, true)}</strong>
            </div>
            <div>
              <span>Payables outstanding</span>
              <strong>{currency(kpis.outstandingPayables ?? 0, code, true)}</strong>
            </div>
          </div>
        </div>
        <div className="plat-ring-wrap">
          <Ring value={progress} />
          <div className="plat-hero-side">
            <div>
              <span>Active projects</span>
              <strong>{number(kpis.activeProjects ?? 0)}</strong>
            </div>
            <div>
              <span>Completed</span>
              <strong>{number(kpis.completedProjects ?? 0)}</strong>
            </div>
            <div>
              <span>Delayed</span>
              <strong>{number(kpis.delayedProjects ?? 0)}</strong>
            </div>
            <div>
              <span>Overdue tasks</span>
              <strong>{number(kpis.overdueTasks ?? 0)}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="plat-kpis">
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <IndianRupee size={11} /> Approved budget
          </div>
          <div className="plat-kpi-value">{currency(kpis.totalBudget ?? 0, code, true)}</div>
          <div className="plat-kpi-foot">Across {number(data.scope.projectCount)} projects</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Wallet size={11} /> Actual spend
          </div>
          <div className="plat-kpi-value">{currency(kpis.actualExpenditure ?? 0, code, true)}</div>
          <div className="plat-kpi-foot">{percent(utilisation)} utilisation</div>
        </div>
        <div className={`plat-kpi ${(kpis.openNcrs ?? 0) > 0 ? 'is-warn' : ''}`}>
          <div className="plat-kpi-label">
            <CircleAlert size={11} /> Open NCRs
          </div>
          <div className="plat-kpi-value">{number(kpis.openNcrs ?? 0)}</div>
          <div className="plat-kpi-foot">{(kpis.pendingApprovals ?? 0)} approvals waiting</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Users size={11} /> Workforce on site
          </div>
          <div className="plat-kpi-value">{number(kpis.workers ?? 0)}</div>
          <div className="plat-kpi-foot">{number(kpis.labourHours ?? 0)} labour hours logged</div>
        </div>
        <div className={`plat-kpi ${(kpis.delayedProjects ?? 0) > 0 ? 'is-bad' : ''}`}>
          <div className="plat-kpi-label">
            <CalendarClock size={11} /> Delayed projects
          </div>
          <div className="plat-kpi-value">{number(kpis.delayedProjects ?? 0)}</div>
          <div className="plat-kpi-foot">{number(kpis.overdueTasks ?? 0)} overdue tasks</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Layers size={11} /> Studio models
          </div>
          <div className="plat-kpi-value">{number(models.length)}</div>
          <div className="plat-kpi-foot">3D scenes saved in Building Studio</div>
        </div>
      </div>

      <div className="plat-grid cols-2-1">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Cash flow</div>
              <div className="plat-panel-sub">Inflow against outflow by month</div>
            </div>
            <Link to="/finance" className="plat-link">
              Finance
            </Link>
          </div>
          <div className="plat-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflow} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="plat-in" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9fc6e8" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#9fc6e8" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="plat-out" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f0be6e" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#f0be6e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" {...axis} />
                <YAxis {...axis} tickFormatter={(value: number) => `${Math.round(value / 100000)}L`} />
                <Tooltip
                  contentStyle={{
                    background: '#12161b',
                    border: '1px solid rgba(206,220,234,0.2)',
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                  formatter={(value: number) => currency(value, code, true)}
                />
                <Area type="monotone" dataKey="inflow" stroke="#cfe6fa" strokeWidth={1.6} fill="url(#plat-in)" />
                <Area type="monotone" dataKey="outflow" stroke="#f0be6e" strokeWidth={1.4} fill="url(#plat-out)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Project status mix</div>
              <div className="plat-panel-sub">{number(statusTotal)} projects tracked</div>
            </div>
          </div>
          <div className="plat-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.statusBreakdown}
                  dataKey="count"
                  nameKey="status"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  stroke="none"
                >
                  {data.statusBreakdown.map((entry, index) => (
                    <Cell key={entry.status} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: '#12161b',
                    border: '1px solid rgba(206,220,234,0.2)',
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="plat-grid cols-2-1">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Budget vs actual</div>
              <div className="plat-panel-sub">Largest projects first</div>
            </div>
            <Link to="/analytics" className="plat-link">
              Analytics
            </Link>
          </div>
          <div className="plat-chart plat-chart-tall">
            {budgetChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetChart} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                  <XAxis type="number" {...axis} tickFormatter={(value: number) => `${Math.round(value / 100000)}L`} />
                  <YAxis type="category" dataKey="code" width={68} {...axis} />
                  <Tooltip
                    contentStyle={{
                      background: '#12161b',
                      border: '1px solid rgba(206,220,234,0.2)',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                    formatter={(value: number) => currency(value, code, true)}
                  />
                  <Bar dataKey="budget" fill="#3a4756" radius={[0, 4, 4, 0]} barSize={9} />
                  <Bar dataKey="spent" fill="#b9d5ec" radius={[0, 4, 4, 0]} barSize={9} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="plat-empty">No budget data yet.</div>
            )}
          </div>
        </div>

        <div className="plat-model-card">
          <div className="plat-eyebrow">
            <Boxes size={11} /> Building Studio
          </div>
          <h3>Model it, price it, then build it.</h3>
          <p>
            Start from an empty scene or a ready assembly. Every part carries a Delhi material rate, so quantities and
            cost update as you model — then run the gravity check before it reaches site.
          </p>
          <div className="plat-model-actions">
            <Link to="/studio" className="plat-btn plat-btn-primary">
              Start a 3D model
            </Link>
            <Link to="/studio?mode=2d" className="plat-btn">
              Draw in 2D CAD
            </Link>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="plat-panel-sub" style={{ marginBottom: 6 }}>
              Latest saved models
            </div>
            {models.length === 0 ? (
              <div className="plat-empty">No studio models yet — start one above.</div>
            ) : (
              <div className="plat-models">
                {models.slice(0, 3).map((model) => (
                  <Link key={model.id} to={`/studio?model=${model.id}`} className="plat-model-row">
                    <div>
                      <strong>{model.name}</strong>
                      <small>Updated {date(model.updatedAt)}</small>
                    </div>
                    <span className="cta">Open →</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="plat-grid cols-1-1">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Project portfolio</div>
              <div className="plat-panel-sub">Budget, spend and progress</div>
            </div>
            <Link to="/projects" className="plat-link">
              View all
            </Link>
          </div>
          <div className="plat-projects">
            {projects.slice(0, 7).map((project) => (
              <Link key={project.id} to={`/projects/${project.id}/dashboard`} className="plat-project">
                <span className="plat-project-name">
                  <strong>{project.name}</strong>
                  <span>
                    {project.code} · {project.client_name ?? 'Own account'}
                  </span>
                </span>
                <span className="plat-project-cell">
                  {currency(project.approved_budget, code, true)}
                  <small>budget</small>
                </span>
                <span className="plat-project-cell">
                  {percent(project.avg_progress)}
                  <small>progress</small>
                </span>
                <span className={`plat-health ${project.health}`}>{project.health.replace('_', ' ')}</span>
              </Link>
            ))}
            {projects.length === 0 ? <div className="plat-empty">No projects yet.</div> : null}
          </div>
        </div>

        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Risk & approvals</div>
              <div className="plat-panel-sub">What needs a decision this week</div>
            </div>
            <Link to="/approvals" className="plat-link">
              Approvals
            </Link>
          </div>
          <div className="plat-list">
            {data.criticalRisks.slice(0, 5).map((risk) => (
              <div key={risk.id} className="plat-list-item is-bad">
                <span>
                  {risk.title} · {risk.project_code}
                </span>
                <span>{risk.severity}</span>
              </div>
            ))}
            {data.pendingApprovals.slice(0, 4).map((approval) => (
              <div key={approval.id} className="plat-list-item">
                <span>{approval.title}</span>
                <span>{approval.project_code ?? approval.entity_type}</span>
              </div>
            ))}
            {data.criticalRisks.length === 0 && data.pendingApprovals.length === 0 ? (
              <div className="plat-empty">Nothing pending — the portfolio is clear.</div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="plat-grid cols-3">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Upcoming milestones</div>
            <CalendarClock size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            {data.upcomingMilestones.slice(0, 5).map((milestone) => (
              <div key={milestone.id} className="plat-list-item">
                <span>{milestone.name}</span>
                <span>{date(milestone.due_date)}</span>
              </div>
            ))}
            {data.upcomingMilestones.length === 0 ? <div className="plat-empty">No milestones scheduled.</div> : null}
          </div>
        </div>
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Material shortages</div>
            <Link to="/inventory" className="plat-link">
              Inventory
            </Link>
          </div>
          <div className="plat-list">
            {data.materialShortages.slice(0, 5).map((material) => (
              <div key={material.id} className="plat-list-item is-bad">
                <span>{material.name}</span>
                <span>
                  {number(material.on_hand)} / {number(material.reorder_level)} {material.unit}
                </span>
              </div>
            ))}
            {data.materialShortages.length === 0 ? <div className="plat-empty">Stock levels are healthy.</div> : null}
          </div>
        </div>
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Jump back in</div>
            <ChartNoAxesCombined size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            <Link to="/boq" className="plat-list-item">
              <span>Work & material list</span>
              <span>
                BOQ <ArrowUpRight size={10} />
              </span>
            </Link>
            <Link to="/takeoff" className="plat-list-item">
              <span>Quantity measurement</span>
              <span>
                Takeoff <ArrowUpRight size={10} />
              </span>
            </Link>
            <Link to="/site" className="plat-list-item">
              <span>Site progress & DPR</span>
              <span>
                Site <ArrowUpRight size={10} />
              </span>
            </Link>
            <Link to="/drawings" className="plat-list-item">
              <span>Drawings register</span>
              <span>
                Drawings <ArrowUpRight size={10} />
              </span>
            </Link>
            <Link to="/reports" className="plat-list-item">
              <span>Reports</span>
              <span>
                Reports <ArrowUpRight size={10} />
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
