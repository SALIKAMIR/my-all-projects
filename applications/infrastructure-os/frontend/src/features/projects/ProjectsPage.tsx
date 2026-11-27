import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, percent } from '@/lib/format';
import type { ProjectSummary } from '@/lib/types';
import { useAuth } from '@/store/auth';
import { useProjects } from '@/components/ProjectPicker';
import { CreateProjectModal } from './ProjectFormModal';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Spinner,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';

const HEALTH_TONE = { on_track: 'positive', at_risk: 'warning', critical: 'danger', not_assessed: 'neutral' } as const;

const HEALTH_RAIL: Record<string, string> = {
  on_track: 'linear-gradient(180deg, #32B77D, #1F7A56)',
  at_risk: 'linear-gradient(180deg, #F2A93F, #B06B12)',
  critical: 'linear-gradient(180deg, #F06A72, #A6303C)',
  not_assessed: 'linear-gradient(180deg, #6C7480, #3A4048)',
};

export function ProjectsPage() {
  const { data, isLoading, error } = useProjects();
  const { has } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [health, setHealth] = useState('');
  const [creating, setCreating] = useState(false);

  const projects = useMemo(() => {
    return (data?.projects ?? []).filter((project) => {
      if (status && project.status !== status) return false;
      if (health && project.health !== health) return false;
      if (search) {
        const term = search.toLowerCase();
        if (
          !project.name.toLowerCase().includes(term) &&
          !project.code.toLowerCase().includes(term) &&
          !(project.client_name ?? '').toLowerCase().includes(term)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [data?.projects, search, status, health]);

  const totals = useMemo(() => {
    const list = data?.projects ?? [];
    return {
      count: list.length,
      budget: list.reduce((sum, project) => sum + Number(project.approved_budget), 0),
      actual: list.reduce((sum, project) => sum + Number(project.actual_expenditure), 0),
    };
  }, [data?.projects]);

  if (isLoading) return <Spinner label="Loading portfolio" />;
  if (error) return <EmptyState title="Could not load projects" description={errorMessage(error)} />;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Project management"
        title="Project Portfolio"
        description={`${totals.count} projects · ${currency(totals.actual, 'INR', true)} committed against ${currency(totals.budget, 'INR', true)} approved budget.`}
        actions={
          has('projects.create') ? (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New project
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, code or client…" className="pl-8" />
        </div>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="w-auto min-w-[150px]" aria-label="Filter by status">
          <option value="">All statuses</option>
          {['planning', 'active', 'on_hold', 'delayed', 'completed', 'cancelled', 'archived'].map((option) => (
            <option key={option} value={option}>
              {option.replace('_', ' ')}
            </option>
          ))}
        </Select>
        <Select value={health} onChange={(event) => setHealth(event.target.value)} className="w-auto min-w-[150px]" aria-label="Filter by health">
          <option value="">All health</option>
          {['on_track', 'at_risk', 'critical', 'not_assessed'].map((option) => (
            <option key={option} value={option}>
              {option.replace('_', ' ')}
            </option>
          ))}
        </Select>
      </div>

      {!projects.length ? (
        <EmptyState
          title="No projects match"
          description="Adjust the filters, or create the first project in this workspace."
          action={
            has('projects.create') ? (
              <Button variant="primary" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="panel project-card group relative flex flex-col gap-3 overflow-hidden p-4 pl-4"
            >
              <span
                className="absolute inset-y-0 left-0 w-[3px]"
                style={{ background: HEALTH_RAIL[project.health] ?? HEALTH_RAIL.not_assessed }}
                aria-hidden
              />
              <span
                className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full opacity-[0.10] blur-2xl transition-opacity duration-300 group-hover:opacity-20"
                style={{ background: 'var(--accent)' }}
                aria-hidden
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">{project.code}</p>
                  <h2 className="mt-0.5 truncate text-[13.5px] font-semibold text-ink transition-colors group-hover:text-[color:var(--accent)]">
                    {project.name}
                  </h2>
                  <p className="truncate text-[11px] text-ink-muted">{project.client_name ?? 'No client recorded'}</p>
                </div>
                <Badge tone={HEALTH_TONE[project.health]}>{project.health.replace('_', ' ')}</Badge>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <StatusBadge status={project.status} />
                <span className={project.overdue_tasks > 0 ? 'text-amber' : ''}>
                  {project.overdue_tasks > 0 ? `${project.overdue_tasks} overdue task(s)` : 'No overdue tasks'}
                </span>
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between text-[11px] text-ink-muted">
                  <span>Physical progress</span>
                  <span className="numeric text-[12px] font-semibold text-ink-soft">{percent(project.avg_progress)}</span>
                </div>
                <ProgressBar
                  value={Number(project.avg_progress)}
                  tone={
                    project.health === 'critical' ? 'danger' : project.health === 'at_risk' ? 'warning' : 'accent'
                  }
                />
              </div>

              <div className="mt-auto grid grid-cols-2 gap-x-3 gap-y-2 border-t border-hairline/80 pt-3 text-[11px]">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] text-ink-faint">Approved budget</p>
                  <p className="numeric mt-0.5 text-[12px] text-ink-soft">{currency(project.approved_budget, project.currency, true)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] text-ink-faint">Committed</p>
                  <p className="numeric mt-0.5 text-[12px] text-ink-soft">{currency(project.actual_expenditure, project.currency, true)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] text-ink-faint">Planned completion</p>
                  <p className="mt-0.5 text-[12px] text-ink-soft">{date(project.planned_end_date)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.1em] text-ink-faint">Open NCRs</p>
                  <p className={`numeric mt-0.5 text-[12px] ${project.open_ncrs > 0 ? 'text-danger' : 'text-ink-soft'}`}>
                    {project.open_ncrs}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateProjectModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(project) => {
          setCreating(false);
          toast.success('Project saved', `${project.code} was written to the database and is available in every workspace.`);
          void queryClient.invalidateQueries({ queryKey: ['projects'] });
          navigate(`/projects/${project.id}`);
        }}
      />
    </div>
  );
}

