import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileText, Flag, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { currency, date, percent, titleCase } from '@/lib/format';
import { useProjects } from '@/components/ProjectPicker';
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
import { DataTable } from '@/components/ui/table';

export function ClientPortalPage() {
  const { me } = useAuth();
  const projects = useProjects();
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeProjectId = activeId ?? projects.data?.projects[0]?.id ?? '';

  const detail = useQuery({
    queryKey: ['client-project', activeProjectId],
    queryFn: () => api.get<{
      project: { name: string; code: string; status: string; health: string; planned_end_date: string | null; avg_progress: string; contract_value: string; currency: string };
      milestones: { id: string; name: string; due_date: string; status: string }[];
      drawings: { id: string; number: string; title: string; revision: string; status: string }[];
    }>(`/api/projects/${activeProjectId}`),
    enabled: Boolean(activeProjectId),
  });

  const documents = useQuery({
    queryKey: ['client-documents', activeProjectId],
    queryFn: () => api.get<{ documents: { id: string; title: string; category: string; updated_at: string; current_version: number }[] }>(
      `/api/documents?projectId=${activeProjectId}`,
    ),
    enabled: Boolean(activeProjectId),
  });

  if (projects.isLoading) return <Spinner label="Loading your projects" />;
  if (projects.error) return <EmptyState title="Portal unavailable" description={errorMessage(projects.error)} />;
  if (!projects.data?.projects.length) {
    return <EmptyState title="No projects shared with you" description="Your account is not yet a member of a project." />;
  }

  const project = detail.data?.project;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={`${me?.company?.name ?? 'Client'} portal`}
        title="Project Portal"
        description="Issued information only: approved drawings, shared documents, milestones and certified progress."
      />

      <div className="flex flex-wrap gap-2">
        {projects.data.projects.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveId(item.id)}
            className={`rounded border px-2.5 py-1.5 text-left text-xs ${
              activeProjectId === item.id ? 'border-amber/50 bg-amber-soft text-amber' : 'border-hairline-strong text-ink-muted hover:text-ink'
            }`}
          >
            <span className="block">{item.code} · {item.name}</span>
            <span className="text-[10px] opacity-70">{titleCase(item.status)}</span>
          </button>
        ))}
      </div>

      {detail.isLoading ? (
        <Spinner label="Loading project" />
      ) : detail.error || !project ? (
        <EmptyState title="Project unavailable" description={errorMessage(detail.error)} />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <Card className="p-4">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">Status</p>
              <div className="mt-1 flex items-center gap-2">
                <StatusBadge status={project.status} />
                <Badge tone={project.health === 'critical' ? 'danger' : project.health === 'at_risk' ? 'warning' : 'positive'}>
                  {titleCase(project.health)}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-ink-muted">Planned completion {date(project.planned_end_date)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">Certified progress</p>
              <p className="numeric mt-1 text-2xl font-semibold text-ink">{percent(project.avg_progress)}</p>
              <div className="mt-2"><ProgressBar value={Number(project.avg_progress)} /></div>
            </Card>
            <Card className="p-4">
              <p className="text-[10px] uppercase tracking-wider text-ink-faint">Contract value</p>
              <p className="numeric mt-1 text-2xl font-semibold text-ink">{currency(project.contract_value, project.currency, true)}</p>
              <p className="mt-2 text-xs text-ink-muted">Financial detail is limited to issued certificates.</p>
            </Card>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Flag className="h-4 w-4 text-ink-faint" /> Milestones
              </h2>
              <ul className="mt-2 divide-y divide-hairline/60">
                {(detail.data?.milestones ?? []).map((milestone) => (
                  <li key={milestone.id} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-ink-soft">{milestone.name}</p>
                      <p className="text-[10px] text-ink-faint">Due {date(milestone.due_date)}</p>
                    </div>
                    <StatusBadge status={milestone.status} />
                  </li>
                ))}
                {!detail.data?.milestones.length ? <li className="py-1.5 text-xs text-ink-muted">No milestones published.</li> : null}
              </ul>
            </Card>

            <Card className="p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <ShieldCheck className="h-4 w-4 text-ink-faint" /> Approved drawings
              </h2>
              <ul className="mt-2 divide-y divide-hairline/60">
                {(detail.data?.drawings ?? []).map((drawing) => (
                  <li key={drawing.id} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-ink-soft">{drawing.number} · {drawing.title}</p>
                      <p className="text-[10px] text-ink-faint">Revision {drawing.revision}</p>
                    </div>
                    <Link to={`/design/${drawing.id}`} className="text-[10px] text-amber hover:underline">View</Link>
                  </li>
                ))}
                {!detail.data?.drawings.length ? <li className="py-1.5 text-xs text-ink-muted">No drawings have been issued to the client.</li> : null}
              </ul>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center gap-1.5 border-b border-hairline px-3 py-2">
              <FileText className="h-4 w-4 text-ink-faint" />
              <h2 className="text-sm font-medium text-ink">Shared documents</h2>
            </div>
            <DataTable
              columns={[
                { key: 'title', label: 'Document' },
                { key: 'category', label: 'Category', render: (row) => titleCase(String(row.category)) },
                { key: 'current_version', label: 'Version', align: 'center', render: (row) => `v${row.current_version}` },
                { key: 'updated_at', label: 'Updated', render: (row) => date(row.updated_at) },
              ]}
              rows={documents.data?.documents ?? []}
              empty="No documents have been shared with you on this project."
            />
          </Card>

          <p className="flex items-center gap-1.5 text-[11px] text-ink-faint">
            <CheckCircle2 className="h-3 w-3 text-approve" />
            The API filters drawings and documents server-side for client accounts; internal records are not exposed.
          </p>
        </>
      )}
    </div>
  );
}
