import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileText, Flag, Inbox } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, dateTime, relative } from '@/lib/format';
import { useAuth } from '@/store/auth';
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatusBadge,
} from '@/components/ui/primitives';

interface WorkspaceData {
  tasks: { id: string; name: string; status: string; progress: string; start_date: string; end_date: string; priority: string; project_id: string; project_code: string; project_name: string }[];
  approvals: { id: string; title: string; status: string; created_at: string; project_code: string | null }[];
  milestones: { id: string; name: string; due_date: string; status: string; project_code: string; project_id: string }[];
  documents: { id: string; title: string; category: string; status: string; updated_at: string; project_id: string }[];
  notifications: { id: string; title: string; body: string | null; kind: string; link: string | null; read_at: string | null; created_at: string }[];
  projects: { id: string; code: string; name: string; status: string; health: string; approved_budget: string; currency: string }[];
}

export function WorkspacePage() {
  const { me } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['workspace'],
    queryFn: () => api.get<WorkspaceData>('/api/workspace'),
  });

  if (isLoading) return <Spinner label="Loading your workspace" />;
  if (error || !data) return <EmptyState title="Workspace unavailable" description={errorMessage(error)} />;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${me?.company?.name ?? 'Workspace'} · ${me?.user?.jobTitle ?? 'Member'}`}
        title={`${greeting}, ${me?.user?.fullName?.split(' ')[0] ?? 'there'}`}
        description="Your assigned work, approvals waiting on you and recent updates across the portfolio."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <CheckCircle2 className="h-4 w-4 text-ink-faint" /> Assigned to me
            </h2>
            <Badge>{data.tasks.length} open</Badge>
          </div>
          <ul className="mt-2 divide-y divide-hairline/60">
            {data.tasks.slice(0, 8).map((task) => (
              <li key={task.id} className="py-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs text-ink-soft">{task.name}</p>
                    <p className="text-[10px] text-ink-faint">
                      {task.project_code} · due {date(task.end_date)} · {task.priority}
                    </p>
                  </div>
                  <Link to={`/projects/${task.project_id}/gantt`} className="shrink-0 text-[10px] text-amber hover:underline">
                    Open
                  </Link>
                </div>
                <div className="mt-1">
                  <ProgressBar value={Number(task.progress)} />
                </div>
              </li>
            ))}
            {!data.tasks.length ? <li className="py-2 text-xs text-ink-muted">No open tasks are assigned to you.</li> : null}
          </ul>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
              <Inbox className="h-4 w-4 text-ink-faint" /> Awaiting your decision
            </h2>
            <Link to="/approvals" className="text-[11px] text-amber hover:underline">Open approvals</Link>
          </div>
          <ul className="mt-2 divide-y divide-hairline/60">
            {data.approvals.map((approval) => (
              <li key={approval.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs text-ink-soft">{approval.title}</p>
                  <p className="text-[10px] text-ink-faint">{approval.project_code ?? 'Company'} · {relative(approval.created_at)}</p>
                </div>
                <StatusBadge status={approval.status} />
              </li>
            ))}
            {!data.approvals.length ? <li className="py-2 text-xs text-ink-muted">No approvals waiting on you.</li> : null}
          </ul>

          <h2 className="mt-4 flex items-center gap-1.5 text-sm font-medium text-ink">
            <Flag className="h-4 w-4 text-ink-faint" /> Upcoming milestones
          </h2>
          <ul className="mt-1 divide-y divide-hairline/60">
            {data.milestones.map((milestone) => (
              <li key={milestone.id} className="flex items-center justify-between gap-2 py-1.5">
                <span className="min-w-0 truncate text-xs text-ink-soft">{milestone.name}</span>
                <span className="shrink-0 text-[10px] text-ink-faint">{milestone.project_code} · {date(milestone.due_date)}</span>
              </li>
            ))}
            {!data.milestones.length ? <li className="py-1.5 text-xs text-ink-muted">No upcoming milestones.</li> : null}
          </ul>
        </Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="p-4">
          <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
            <FileText className="h-4 w-4 text-ink-faint" /> Recent documents
          </h2>
          <ul className="mt-2 space-y-1.5">
            {data.documents.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-2">
                <Link to={`/documents?projectId=${doc.project_id}`} className="min-w-0 truncate text-xs text-ink-soft hover:text-amber">
                  {doc.title}
                </Link>
                <span className="shrink-0 text-[10px] text-ink-faint">{date(doc.updated_at)}</span>
              </li>
            ))}
            {!data.documents.length ? <li className="text-xs text-ink-muted">No documents yet.</li> : null}
          </ul>
        </Card>

        <Card className="p-4">
          <h2 className="text-sm font-medium text-ink">My projects</h2>
          <ul className="mt-2 space-y-1.5">
            {data.projects.map((project) => (
              <li key={project.id} className="flex items-center justify-between gap-2">
                <Link to={`/projects/${project.id}`} className="min-w-0 truncate text-xs text-ink-soft hover:text-amber">
                  {project.code} · {project.name}
                </Link>
                <StatusBadge status={project.health} />
              </li>
            ))}
            {!data.projects.length ? <li className="text-xs text-ink-muted">No projects in scope.</li> : null}
          </ul>
        </Card>

        <Card className="p-4">
          <h2 className="text-sm font-medium text-ink">Latest notifications</h2>
          <ul className="mt-2 space-y-1.5">
            {data.notifications.map((notification) => (
              <li key={notification.id}>
                <Link to={notification.link ?? '/notifications'} className="block text-xs text-ink-soft hover:text-amber">
                  {notification.title}
                </Link>
                <p className="text-[10px] text-ink-faint">{dateTime(notification.created_at)}</p>
              </li>
            ))}
            {!data.notifications.length ? <li className="text-xs text-ink-muted">Nothing new.</li> : null}
          </ul>
        </Card>
      </div>

      <p className="text-[11px] text-ink-faint">
        Portfolio budget in scope: {currency(data.projects.reduce((sum, project) => sum + Number(project.approved_budget), 0), 'INR', true)}
      </p>
    </div>
  );
}
