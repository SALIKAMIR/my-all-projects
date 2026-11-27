import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  CalendarClock,
  CircleAlert,
  IndianRupee,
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
  budgetByProject: { id: string; code: string; name: string; budget: number; actual: number; progress: number }[];
  cashflow: { month: string; inflow: number; outflow: number }[];
  upcomingMilestones: { id: string; name: string; due_date: string; project_code: string; project_id: string }[];
  criticalRisks: { id: string; title: string; severity: string; status: string; project_code: string; project_id: string }[];
  pendingApprovals: { id: string; title: string; entity_type: string; project_code: string | null }[];
  materialShortages: { id: string; name: string; unit: string; reorder_level: string; on_hand: string }[];
}

interface StudioModel {
  id: string;
  name: string;
  projectId: string | null;
  updatedAt: string;
}

const axis = { stroke: '#54616e', fontSize: 9.5, tickLine: false, axisLine: false } as const;

export function ProjectDashboardPage() {
  const { id = '' } = useParams();
  const { me } = useAuth();
  const { data: projectsData, isLoading: projectsLoading } = useProjects();
  const project = projectsData?.projects.find((entry) => entry.id === id);

  const query = useQuery({
    queryKey: ['project-dashboard', id],
    queryFn: () => api.get<DashboardData>(`/api/analytics/dashboard?projectId=${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });

  const modelsQuery = useQuery({
    queryKey: ['studio-models', id],
    queryFn: () => api.get<{ models: StudioModel[] }>(`/api/studio/models?projectId=${encodeURIComponent(id)}`),
    enabled: Boolean(id),
  });

  const code = me?.company?.currency ?? 'INR';

  if (projectsLoading || query.isLoading) return <Spinner label="Loading project position" />;
  if (query.error || !query.data) {
    return (
      <div className="plat">
        <EmptyState title="Project dashboard unavailable" description={errorMessage(query.error)} />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="plat">
        <EmptyState
          title="Project not found"
          description="This project is not available in the current workspace."
          action={
            <Link to="/projects" className="plat-btn">
              Back to portfolio
            </Link>
          }
        />
      </div>
    );
  }

  const data = query.data;
  const kpis = data.kpis;
  const utilisation = kpis.totalBudget ? (kpis.actualExpenditure / kpis.totalBudget) * 100 : 0;
  const cashflow = (data.cashflow ?? []).map((row) => ({
    ...row,
    label: new Date(`${row.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
  }));
  const models = modelsQuery.data?.models ?? [];

  return (
    <div className="plat">
      <div className="plat-topline">
        <div>
          <Link to="/" className="plat-eyebrow" style={{ textDecoration: 'none' }}>
            <ArrowLeft size={11} /> Portfolio dashboard
          </Link>
          <h1 className="plat-title">{project.name}</h1>
          <p className="plat-sub">
            {project.code} · {project.client_name ?? 'Own account'} · {project.status.replace('_', ' ')} ·{' '}
            {project.project_type}
          </p>
        </div>
        <div className="plat-tools">
          <Link to={`/studio?project=${project.id}`} className="plat-btn plat-btn-primary">
            Open 3D model →
          </Link>
          <Link to={`/studio?project=${project.id}&mode=2d`} className="plat-btn">
            Draw 2D plan
          </Link>
        </div>
      </div>

      <div className="plat-hero">
        <div>
          <div className="plat-hero-label">Approved budget</div>
          <div className="plat-hero-value">
            {currency(kpis.totalBudget ?? 0, code, true)} <small>{code}</small>
          </div>
          <div className="plat-hero-meta">
            <span className={`plat-chip ${utilisation > 100 ? 'is-warn' : 'is-good'}`}>
              <Wallet size={11} /> {currency(kpis.actualExpenditure ?? 0, code, true)} spent · {percent(utilisation)}
            </span>
            <span className={`plat-chip ${project.health === 'critical' ? 'is-warn' : ''}`}>
              {project.health.replace('_', ' ')}
            </span>
            <span className="plat-chip">
              <CircleAlert size={11} /> {number(kpis.criticalRisks ?? 0)} critical risks
            </span>
          </div>
          <div className="plat-bar">
            <span style={{ width: `${Math.min(100, utilisation)}%` }} />
          </div>
          <div className="plat-hero-side" style={{ marginTop: 14 }}>
            <div>
              <span>Contract value</span>
              <strong>{currency(project.contract_value, code, true)}</strong>
            </div>
            <div>
              <span>Receivables</span>
              <strong>{currency(project.receivables_outstanding, code, true)}</strong>
            </div>
            <div>
              <span>Committed payable</span>
              <strong>{currency(project.committed_payable, code, true)}</strong>
            </div>
          </div>
        </div>
        <div className="plat-hero-side" style={{ justifyContent: 'center' }}>
          <div>
            <span>Weighted progress</span>
            <strong>{percent(project.avg_progress)}</strong>
          </div>
          <div>
            <span>Tasks done</span>
            <strong>
              {number(project.completed_tasks)} / {number(project.task_count)}
            </strong>
          </div>
          <div>
            <span>Overdue tasks</span>
            <strong>{number(project.overdue_tasks)}</strong>
          </div>
          <div>
            <span>Open NCRs</span>
            <strong>{number(project.open_ncrs)}</strong>
          </div>
          <div>
            <span>Pending approvals</span>
            <strong>{number(project.pending_approvals)}</strong>
          </div>
          <div>
            <span>Planned finish</span>
            <strong>{project.planned_end_date ? date(project.planned_end_date) : '—'}</strong>
          </div>
        </div>
      </div>

      <div className="plat-kpis">
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <IndianRupee size={11} /> Budget
          </div>
          <div className="plat-kpi-value">{currency(kpis.totalBudget ?? 0, code, true)}</div>
          <div className="plat-kpi-foot">{percent(utilisation)} utilised</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Wallet size={11} /> Spend
          </div>
          <div className="plat-kpi-value">{currency(kpis.actualExpenditure ?? 0, code, true)}</div>
          <div className="plat-kpi-foot">{currency(project.committed_payable, code, true)} committed</div>
        </div>
        <div className={`plat-kpi ${(kpis.openNcrs ?? 0) > 0 ? 'is-warn' : ''}`}>
          <div className="plat-kpi-label">
            <CircleAlert size={11} /> Open NCRs
          </div>
          <div className="plat-kpi-value">{number(kpis.openNcrs ?? 0)}</div>
          <div className="plat-kpi-foot">{number(kpis.pendingApprovals ?? 0)} approvals waiting</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Users size={11} /> Workers
          </div>
          <div className="plat-kpi-value">{number(kpis.workers ?? 0)}</div>
          <div className="plat-kpi-foot">{number(kpis.labourHours ?? 0)} hours logged</div>
        </div>
        <div className="plat-kpi">
          <div className="plat-kpi-label">
            <Boxes size={11} /> Studio models
          </div>
          <div className="plat-kpi-value">{number(models.length)}</div>
          <div className="plat-kpi-foot">Saved for this project</div>
        </div>
        <div className={`plat-kpi ${(kpis.overdueTasks ?? 0) > 0 ? 'is-bad' : ''}`}>
          <div className="plat-kpi-label">
            <CalendarClock size={11} /> Overdue
          </div>
          <div className="plat-kpi-value">{number(kpis.overdueTasks ?? 0)}</div>
          <div className="plat-kpi-foot">{number(project.overdue_milestones)} milestones late</div>
        </div>
      </div>

      <div className="plat-grid cols-2-1">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Cash flow</div>
              <div className="plat-panel-sub">Inflow against outflow</div>
            </div>
            <Link to="/finance" className="plat-link">
              Finance
            </Link>
          </div>
          <div className="plat-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cashflow} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="proj-in" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9fc6e8" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#9fc6e8" stopOpacity={0.02} />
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
                <Area type="monotone" dataKey="inflow" stroke="#cfe6fa" strokeWidth={1.6} fill="url(#proj-in)" />
                <Area type="monotone" dataKey="outflow" stroke="#f0be6e" strokeWidth={1.4} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="plat-panel">
          <div className="plat-panel-head">
            <div>
              <div className="plat-panel-title">Budget by package</div>
              <div className="plat-panel-sub">Planned against actual</div>
            </div>
          </div>
          <div className="plat-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.budgetByProject} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="code" {...axis} />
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
                <Bar dataKey="budget" fill="#3a4756" radius={[4, 4, 0, 0]} barSize={14} />
                <Bar dataKey="actual" fill="#b9d5ec" radius={[4, 4, 0, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="plat-grid cols-3">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Milestones</div>
            <CalendarClock size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            {data.upcomingMilestones.slice(0, 6).map((milestone) => (
              <div key={milestone.id} className="plat-list-item">
                <span>{milestone.name}</span>
                <span>{date(milestone.due_date)}</span>
              </div>
            ))}
            {data.upcomingMilestones.length === 0 ? <div className="plat-empty">No milestones due.</div> : null}
          </div>
        </div>

        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Risks & approvals</div>
            <Link to="/quality" className="plat-link">
              Quality
            </Link>
          </div>
          <div className="plat-list">
            {data.criticalRisks.slice(0, 4).map((risk) => (
              <div key={risk.id} className="plat-list-item is-bad">
                <span>{risk.title}</span>
                <span>{risk.severity}</span>
              </div>
            ))}
            {data.pendingApprovals.slice(0, 3).map((approval) => (
              <div key={approval.id} className="plat-list-item">
                <span>{approval.title}</span>
                <span>{approval.entity_type}</span>
              </div>
            ))}
            {data.criticalRisks.length === 0 && data.pendingApprovals.length === 0 ? (
              <div className="plat-empty">No open risks.</div>
            ) : null}
          </div>
        </div>

        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Models & materials</div>
            <Link to={`/studio?project=${project.id}`} className="plat-link">
              Studio
            </Link>
          </div>
          <div className="plat-models">
            {models.slice(0, 4).map((model) => (
              <Link key={model.id} to={`/studio?project=${project.id}&model=${model.id}`} className="plat-model-row">
                <div>
                  <strong>{model.name}</strong>
                  <small>{date(model.updatedAt)}</small>
                </div>
                <span className="cta">Open →</span>
              </Link>
            ))}
            {models.length === 0 ? (
              <div className="plat-empty">No 3D model saved yet. Start one in Building Studio.</div>
            ) : null}
          </div>
          <div className="plat-list" style={{ marginTop: 8 }}>
            {data.materialShortages.slice(0, 3).map((material) => (
              <div key={material.id} className="plat-list-item is-bad">
                <span>{material.name}</span>
                <span>
                  {number(material.on_hand)} {material.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="plat-grid cols-3">
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Project records</div>
            <ArrowUpRight size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            <Link to="/boq" className="plat-list-item">
              <span>Work & material list</span>
              <span>BOQ</span>
            </Link>
            <Link to="/takeoff" className="plat-list-item">
              <span>Quantity measurement</span>
              <span>Takeoff</span>
            </Link>
            <Link to="/drawings" className="plat-list-item">
              <span>Drawings</span>
              <span>Register</span>
            </Link>
          </div>
        </div>
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Site & delivery</div>
            <ArrowUpRight size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            <Link to="/site" className="plat-list-item">
              <span>Progress & DPR</span>
              <span>Site</span>
            </Link>
            <Link to={`/projects/${project.id}/gantt`} className="plat-list-item">
              <span>Gantt timeline</span>
              <span>Schedule</span>
            </Link>
            <Link to="/procurement" className="plat-list-item">
              <span>Purchasing</span>
              <span>Supply</span>
            </Link>
          </div>
        </div>
        <div className="plat-panel">
          <div className="plat-panel-head">
            <div className="plat-panel-title">Commercial</div>
            <ArrowUpRight size={13} color="#7f8fa1" />
          </div>
          <div className="plat-list">
            <Link to="/finance" className="plat-list-item">
              <span>Budget & billing</span>
              <span>Finance</span>
            </Link>
            <Link to="/inventory" className="plat-list-item">
              <span>Stock position</span>
              <span>Inventory</span>
            </Link>
            <Link to="/reports" className="plat-list-item">
              <span>Reports</span>
              <span>Export</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
