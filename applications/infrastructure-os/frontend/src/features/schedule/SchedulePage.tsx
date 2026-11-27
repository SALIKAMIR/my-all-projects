import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '@/lib/api';
import { date, number, percent } from '@/lib/format';
import type { ScheduleTask } from '@/lib/types';
import {
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { ProjectPicker } from '@/components/ProjectPicker';

interface ScheduleResponse {
  tasks: ScheduleTask[];
  dependencies: { id: string }[];
  criticalPath: string[];
  cycleFree: boolean;
}

export function SchedulePage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';

  const schedule = useQuery({
    queryKey: ['schedule', projectId],
    queryFn: () => api.get<ScheduleResponse>(`/api/projects/${projectId}/schedule`),
    enabled: Boolean(projectId),
  });

  const tasks = schedule.data?.tasks ?? [];
  const critical = new Set(schedule.data?.criticalPath ?? []);
  const overdue = tasks.filter((task) => task.status !== 'completed' && task.end_date < new Date().toISOString().slice(0, 10));
  const complete = tasks.filter((task) => task.status === 'completed').length;
  const average =
    tasks.length ? tasks.reduce((sum, task) => sum + Number(task.progress), 0) / tasks.length : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Planning & scheduling"
        title="Schedule Control"
        description="Task register with dependency count, critical path and progress. Use the Gantt planner to move work."
        actions={<ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />}
      />

      {!projectId ? (
        <EmptyState title="Select a project" description="Schedules are project-scoped with dependency recalculation." />
      ) : schedule.isLoading ? (
        <Spinner label="Loading schedule" />
      ) : schedule.error ? (
        <EmptyState title="Could not load schedule" description={errorMessage(schedule.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Tasks" value={number(tasks.length)} hint={`${complete} completed`} />
            <StatCard label="Average progress" value={percent(average)} tone="positive" />
            <StatCard label="Overdue" value={number(overdue.length)} tone={overdue.length ? 'danger' : 'default'} hint="Not completed past finish date" />
            <StatCard label="Dependencies" value={number(schedule.data?.dependencies.length ?? 0)} hint={schedule.data?.cycleFree ? 'No cycles detected' : 'Cycle detected'} />
          </div>

          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">Critical path tasks</p>
              <Link
                to={`/projects/${projectId}/gantt`}
                className="text-xs text-amber hover:underline"
              >
                Open Gantt planner
              </Link>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {critical.size ? (
                [...critical].map((id) => {
                  const task = tasks.find((item) => item.id === id);
                  return task ? (
                    <span key={id} className="rounded border border-danger/30 bg-danger/10 px-1.5 py-0.5 text-[10px] text-danger">
                      {task.name}
                    </span>
                  ) : null;
                })
              ) : (
                <p className="text-xs text-ink-muted">No critical path computed yet.</p>
              )}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <DataTable<ScheduleTask>
              columns={[
                { key: 'wbs_code', label: 'WBS', width: '70px' },
                { key: 'name', label: 'Task' },
                { key: 'status', label: 'Status', render: (task) => <StatusBadge status={task.status} /> },
                { key: 'start_date', label: 'Start', render: (task) => date(task.start_date) },
                { key: 'end_date', label: 'Finish', render: (task) => date(task.end_date) },
                {
                  key: 'progress',
                  label: 'Progress',
                  width: '150px',
                  render: (task) => (
                    <div className="flex items-center gap-2">
                      <ProgressBar value={Number(task.progress)} />
                      <span className="numeric w-9 text-right text-[11px] text-ink-faint">{Math.round(Number(task.progress))}%</span>
                    </div>
                  ),
                },
                { key: 'assignee_name', label: 'Owner', render: (task) => task.assignee_name ?? '—' },
                {
                  key: 'critical',
                  label: 'Critical',
                  render: (task) => (critical.has(task.id) ? <StatusBadge status="critical" /> : <span className="text-ink-faint">—</span>),
                },
              ]}
              rows={tasks}
              empty={
                <span>
                  No tasks yet. <Link to={`/projects/${projectId}/gantt`} className="text-amber hover:underline">Build the plan in the Gantt planner.</Link>
                </span>
              }
            />
          </Card>
        </>
      )}
    </div>
  );
}
