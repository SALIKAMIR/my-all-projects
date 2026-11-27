import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArrowUpRight, Copy, Download, Pencil } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, dateTime, number, percent, titleCase } from '@/lib/format';
import type { ProjectSummary, ScheduleTask } from '@/lib/types';
import { useAuth } from '@/store/auth';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { EditProjectModal } from './ProjectFormModal';
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';

type Tab = 'overview' | 'tasks' | 'milestones' | 'risks' | 'issues' | 'team' | 'drawings' | 'activity' | 'settings';

interface Detail {
  project: ProjectSummary;
  phases: Record<string, unknown>[];
  milestones: Record<string, unknown>[];
  tasks: ScheduleTask[];
  dependencies: Record<string, unknown>[];
  risks: Record<string, unknown>[];
  issues: Record<string, unknown>[];
  members: Record<string, unknown>[];
  drawings: Record<string, unknown>[];
  approvals: Record<string, unknown>[];
  activity: Record<string, unknown>[];
}

export function ProjectDetailPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'overview';
  const { has } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [duplicateForm, setDuplicateForm] = useState({ code: '', name: '' });

  const query = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.get<Detail>(`/api/projects/${id}`),
    enabled: Boolean(id),
  });

  const archive = useMutation({
    mutationFn: () => api.delete(`/api/projects/${id}`),
    onSuccess: () => {
      toast.success('Project archived');
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate('/projects');
    },
    onError: (error) => toast.error('Could not archive project', errorMessage(error)),
  });

  const duplicate = useMutation({
    mutationFn: () => api.post<{ project: ProjectSummary }>(`/api/projects/${id}/duplicate`, duplicateForm),
    onSuccess: (data) => {
      toast.success('Project duplicated');
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      navigate(`/projects/${data.project.id}`);
    },
    onError: (error) => toast.error('Could not duplicate project', errorMessage(error)),
  });

  if (query.isLoading) return <Spinner label="Loading project" />;
  if (query.error || !query.data) return <EmptyState title="Project not found" description={errorMessage(query.error)} />;

  const { project } = query.data;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={project.code}
        title={project.name}
        description={project.description ?? `${titleCase(project.project_type)} project for ${project.client_name ?? 'client not recorded'}.`}
        actions={
          <>
            <Badge tone={project.health === 'critical' ? 'danger' : project.health === 'at_risk' ? 'warning' : 'positive'}>
              {titleCase(project.health)}
            </Badge>
            <StatusBadge status={project.status} />
            <Button variant="secondary" onClick={() => navigate(`/projects/${project.id}/dashboard`)}>
              Project dashboard
            </Button>
            {has('schedule.view') ? (
              <Button variant="secondary" onClick={() => navigate(`/projects/${project.id}/gantt`)}>
                Open Gantt
              </Button>
            ) : null}
            {has('projects.edit') ? (
              <Button variant="primary" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved budget" value={currency(project.approved_budget, project.currency, true)} hint={`Contract ${currency(project.contract_value, project.currency, true)}`} />
        <StatCard label="Committed cost" value={currency(project.actual_expenditure, project.currency, true)} hint={`${percent(Number(project.approved_budget) ? (Number(project.actual_expenditure) / Number(project.approved_budget)) * 100 : 0)} of budget`} tone="warning" />
        <StatCard label="Progress" value={percent(project.avg_progress)} hint={`${project.completed_tasks} of ${project.task_count} tasks complete`} tone="positive" />
        <StatCard label="Overdue" value={number(project.overdue_tasks)} hint={`${project.overdue_milestones} milestone(s) overdue`} tone={project.overdue_tasks ? 'danger' : 'default'} />
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'tasks', label: 'Tasks', count: query.data.tasks.length },
          { value: 'milestones', label: 'Milestones', count: query.data.milestones.length },
          { value: 'risks', label: 'Risks', count: query.data.risks.length },
          { value: 'issues', label: 'Issues', count: query.data.issues.length },
          { value: 'team', label: 'Team', count: query.data.members.length },
          { value: 'drawings', label: 'Drawings', count: query.data.drawings.length },
          { value: 'activity', label: 'Activity' },
          { value: 'settings', label: 'Settings' },
        ]}
      />

      {tab === 'overview' ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-2">
            <h2 className="text-sm font-medium text-ink">Delivery snapshot</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              {[
                ['Client', project.client_name ?? '—'],
                ['Project type', titleCase(project.project_type)],
                ['Location', [project.city, project.district, project.country].filter(Boolean).join(', ') || '—'],
                ['PIN code', project.pin_code ?? '—'],
                ['Start date', date(project.start_date)],
                ['Planned completion', date(project.planned_end_date)],
                ['Open NCRs', String(project.open_ncrs)],
                ['Critical risks', String(project.critical_risks)],
                ['Pending approvals', String(project.pending_approvals)],
                ['Receivables outstanding', currency(project.receivables_outstanding, project.currency, true)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] uppercase tracking-wider text-ink-faint">{label}</dt>
                  <dd className="mt-0.5 text-ink-soft">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-[11px] text-ink-muted">
                <span>Physical progress</span>
                <span className="numeric">{percent(project.avg_progress)}</span>
              </div>
              <ProgressBar value={Number(project.avg_progress)} />
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="text-sm font-medium text-ink">Phases</h2>
            <ul className="mt-3 space-y-2">
              {query.data.phases.length ? (
                query.data.phases.map((phase) => (
                  <li key={String(phase.id)}>
                    <div className="flex items-center justify-between text-xs text-ink-soft">
                      <span>{String(phase.name)}</span>
                      <span className="numeric text-ink-faint">{percent(phase.progress, 0)}</span>
                    </div>
                    <div className="mt-1">
                      <ProgressBar value={Number(phase.progress)} />
                    </div>
                  </li>
                ))
              ) : (
                <p className="text-xs text-ink-muted">No phases defined. Add phases from the schedule workspace.</p>
              )}
            </ul>
          </Card>
        </div>
      ) : null}

      {tab === 'tasks' ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-end border-b border-hairline px-3 py-2">
            <a
              href={`/api/exports/tasks.xlsx?projectId=${project.id}`}
              className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink"
            >
              <Download className="h-3.5 w-3.5" /> Export tasks
            </a>
          </div>
          <DataTable<ScheduleTask>
            columns={[
              { key: 'wbs_code', label: 'WBS', width: '70px' },
              { key: 'name', label: 'Task' },
              { key: 'status', label: 'Status', render: (task) => <StatusBadge status={task.status} /> },
              { key: 'start_date', label: 'Start', render: (task) => date(task.start_date) },
              { key: 'end_date', label: 'Finish', render: (task) => date(task.end_date) },
              { key: 'progress', label: 'Progress', align: 'right', render: (task) => percent(task.progress) },
              { key: 'assignee_name', label: 'Owner', render: (task) => task.assignee_name ?? '—' },
            ]}
            rows={query.data.tasks}
            empty="No tasks yet. Open the Gantt planner to build the schedule."
          />
        </Card>
      ) : null}

      {tab === 'milestones' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={[
              { key: 'name', label: 'Milestone' },
              { key: 'due_date', label: 'Due', render: (row) => date(row.due_date) },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'amount', label: 'Value', align: 'right', render: (row) => currency(row.amount, project.currency) },
            ]}
            rows={query.data.milestones}
            empty="No milestones recorded."
          />
        </Card>
      ) : null}

      {tab === 'risks' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={[
              { key: 'title', label: 'Risk' },
              { key: 'severity', label: 'Severity', render: (row) => <StatusBadge status={row.severity} /> },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'owner_name', label: 'Owner', render: (row) => String(row.owner_name ?? '—') },
              { key: 'due_date', label: 'Review', render: (row) => date(row.due_date) },
            ]}
            rows={query.data.risks}
            empty="No risks logged for this project."
          />
        </Card>
      ) : null}

      {tab === 'issues' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={[
              { key: 'title', label: 'Issue' },
              { key: 'severity', label: 'Severity', render: (row) => <StatusBadge status={row.severity} /> },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'due_date', label: 'Due', render: (row) => date(row.due_date) },
            ]}
            rows={query.data.issues}
            empty="No issues recorded."
          />
        </Card>
      ) : null}

      {tab === 'team' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={[
              { key: 'full_name', label: 'Member' },
              { key: 'email', label: 'Email' },
              { key: 'project_role', label: 'Project role', render: (row) => titleCase(String(row.project_role)) },
              { key: 'role_name', label: 'Company role', render: (row) => String(row.role_name ?? '—') },
            ]}
            rows={query.data.members}
            empty="No project members assigned."
          />
        </Card>
      ) : null}

      {tab === 'drawings' ? (
        <Card className="overflow-hidden">
          <DataTable
            columns={[
              { key: 'number', label: 'Number' },
              { key: 'title', label: 'Title' },
              { key: 'discipline', label: 'Discipline', render: (row) => titleCase(String(row.discipline)) },
              { key: 'revision', label: 'Rev' },
              { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
              {
                key: 'open',
                label: '',
                align: 'right',
                render: (row) => (
                  <Link to={`/design/${String(row.id)}`} className="inline-flex items-center gap-1 text-amber hover:underline">
                    Open <ArrowUpRight className="h-3 w-3" />
                  </Link>
                ),
              },
            ]}
            rows={query.data.drawings}
            empty="No drawings registered."
          />
        </Card>
      ) : null}

      {tab === 'activity' ? (
        <Card className="p-4">
          <ol className="relative space-y-3 border-l border-hairline pl-4">
            {query.data.activity.length ? (
              query.data.activity.map((entry) => (
                <li key={String(entry.id)} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-amber/70" />
                  <p className="text-xs text-ink-soft">{String(entry.summary ?? entry.action)}</p>
                  <p className="text-[10px] text-ink-faint">
                    {String(entry.user_name ?? 'System')} · {dateTime(entry.created_at)}
                  </p>
                </li>
              ))
            ) : (
              <li className="text-xs text-ink-muted">No activity recorded yet.</li>
            )}
          </ol>
        </Card>
      ) : null}

      {tab === 'settings' ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <Card className="p-4 lg:col-span-2">
            <h2 className="text-sm font-medium text-ink">Project administration</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Project code, budget and dates are edited through the project form. Status transitions are validated by the
              server so invalid lifecycle moves are rejected.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {has('projects.edit') ? (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit project
                </Button>
              ) : null}
              {has('projects.create') ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDuplicateForm({ code: `${project.code}-C`, name: `${project.name} (copy)` });
                    setDuplicating(true);
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate
                </Button>
              ) : null}
              {has('projects.delete') ? (
                <Button variant="danger" onClick={() => setArchiving(true)}>
                  <Archive className="h-3.5 w-3.5" /> Archive project
                </Button>
              ) : null}
            </div>
          </Card>
          <Card className="p-4 text-xs leading-relaxed text-ink-muted">
            <h2 className="text-sm font-medium text-ink">Data protection</h2>
            <p className="mt-2">
              Archiving soft-deletes the project and hides it from the portfolio. Records, audit history and linked
              transactions are retained for traceability.
            </p>
          </Card>
        </div>
      ) : null}

      <EditProjectModal
        open={editing}
        project={project}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          toast.success('Project updated');
          void queryClient.invalidateQueries({ queryKey: ['project', id] });
          void queryClient.invalidateQueries({ queryKey: ['projects'] });
        }}
      />

      <Modal
        open={duplicating}
        onClose={() => setDuplicating(false)}
        title="Duplicate project"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDuplicating(false)}>Cancel</Button>
            <Button variant="primary" loading={duplicate.isPending} onClick={() => duplicate.mutate()}>
              Duplicate
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="New code" required>
            <Input value={duplicateForm.code} onChange={(event) => setDuplicateForm({ ...duplicateForm, code: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="New name" required>
            <Input value={duplicateForm.name} onChange={(event) => setDuplicateForm({ ...duplicateForm, name: event.target.value })} />
          </Field>
          <p className="text-xs text-ink-muted">Phases and team membership are copied. Tasks and transactions are not.</p>
        </div>
      </Modal>

      <ConfirmDialog
        open={archiving}
        title="Archive this project?"
        message="The project will be hidden from active views. Financial and delivery records are retained and auditable."
        confirmLabel="Archive project"
        destructive
        loading={archive.isPending}
        onClose={() => setArchiving(false)}
        onConfirm={() => archive.mutate()}
      />
    </div>
  );
}

