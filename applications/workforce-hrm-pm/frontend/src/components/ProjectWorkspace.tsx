import React, { useCallback, useEffect, useState } from 'react';
import { X, Users, Clock, CheckSquare, Activity, CalendarDays, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../services/api';

interface ProjectWorkspaceProps {
  projectId: string | null;
  onClose: () => void;
  onRefresh: () => void;
}

type TabId = 'overview' | 'tasks' | 'time' | 'activity';

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'time', label: 'Time & budget' },
  { id: 'activity', label: 'Activity' },
];

const statuses = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({ projectId, onClose, onRefresh }) => {
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');
  const [savingStatus, setSavingStatus] = useState(false);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}`);
      setProject(res.data);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Project could not be loaded');
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    setTab('overview');
    load();
  }, [projectId, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (projectId) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [projectId, onClose]);

  if (!projectId) return null;

  const changeStatus = async (status: string) => {
    setSavingStatus(true);
    try {
      await apiRequest(`/projects/${projectId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not update project status');
    } finally {
      setSavingStatus(false);
    }
  };

  const tasks = project?.tasks || [];
  const done = tasks.filter((t: any) => t.status === 'DONE').length;
  const progress = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;
  const loggedHours = project?.loggedHours ?? 0;
  const estimateHours = tasks.reduce((sum: number, t: any) => sum + (t.estimatedHours || 0), 0);
  const budgetUsedPct = Math.min(100, Math.round((loggedHours / Math.max(estimateHours, 1)) * 100));

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <aside className="relative h-full w-full max-w-2xl bg-[var(--bg-surface-1)] border-l border-[var(--border-default)] shadow-2xl flex flex-col">
        <header className="px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface-3)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                  {project?.code || '…'}
                </span>
                <select
                  value={project?.status || 'ACTIVE'}
                  onChange={(e) => changeStatus(e.target.value)}
                  disabled={savingStatus || !project}
                  className="text-[11px] bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] rounded-md px-1.5 py-0.5 text-[var(--text-secondary)]"
                  aria-label="Project status"
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>{s.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>
              <h2 className="text-base font-semibold text-[var(--text-primary)] truncate mt-1.5">
                {project?.name || 'Project workspace'}
              </h2>
              <p className="text-xs text-[var(--text-muted)] line-clamp-2">{project?.description || 'No description provided.'}</p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.04]" aria-label="Close project">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
              <span>{done} of {tasks.length} tasks complete</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--bg-surface-3)] overflow-hidden">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </header>

        <div className="flex items-center gap-1 px-4 py-2 border-b border-[var(--border-subtle)] overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                tab === t.id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && <div className="text-xs text-[var(--text-muted)]">Loading project workspace…</div>}

          {!loading && error && (
            <div className="panel-surface rounded-lg p-3 text-xs text-[var(--status-danger)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {!loading && project && tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Budget" value={`₹${(project.budget || 0).toLocaleString('en-IN')}`} />
                <Stat label="Logged hours" value={`${loggedHours}h`} />
                <Stat label="Estimated hours" value={`${estimateHours}h`} />
                <Stat label="Team size" value={`${(project.members || []).length}`} />
              </div>

              <div className="panel-surface rounded-lg p-4 space-y-2">
                <Row label="Project manager" value={project.manager ? `${project.manager.firstName} ${project.manager.lastName}` : 'Unassigned'} />
                <Row label="Start date" value={project.startDate} />
                <Row label="Target end" value={project.endDate} />
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Team
                </h3>
                {(project.members || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No team members assigned yet.</p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {project.members.map((m: any) => (
                      <li key={m.id} className="panel-surface rounded-lg px-3 py-2 flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-[10px] font-bold">
                          {m.firstName?.charAt(0)}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs text-[var(--text-primary)] truncate">{m.firstName} {m.lastName}</span>
                          <span className="block text-[10px] text-[var(--text-muted)] truncate">{m.designation}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {!loading && project && tab === 'tasks' && (
            <div className="space-y-2">
              {tasks.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-8">No tasks created for this project yet.</p>
              ) : (
                tasks.map((t: any) => {
                  const assignee = (project.members || []).find((m: any) => m.id === t.assigneeId);
                  return (
                    <div key={t.id} className="panel-surface rounded-lg px-3 py-2.5 flex items-center gap-3">
                      <CheckSquare className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-xs text-[var(--text-primary)] truncate">{t.title}</span>
                        <span className="block text-[11px] text-[var(--text-muted)] truncate">
                          {t.priority} · {t.estimatedHours}h · {assignee ? `${assignee.firstName} ${assignee.lastName}` : 'Unassigned'}
                        </span>
                      </div>
                      <span className={`badge ${t.status === 'DONE' ? 'badge-success' : t.status === 'BLOCKED' ? 'badge-danger' : 'badge-neutral'} shrink-0`}>
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {!loading && project && tab === 'time' && (
            <div className="space-y-4">
              <div className="panel-surface rounded-lg p-4">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-[var(--text-muted)]">Effort consumed</span>
                  <span className="text-[var(--text-primary)] font-medium">{budgetUsedPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--bg-surface-3)] overflow-hidden">
                  <div className="h-full bg-[var(--accent)]" style={{ width: `${budgetUsedPct}%` }} />
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-2">{loggedHours}h logged against {estimateHours}h estimated.</p>
              </div>

              {(project.timeEntries || []).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">No time logged for this project.</p>
              ) : (
                <ul className="panel-surface rounded-lg divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {project.timeEntries.slice(-15).reverse().map((entry: any) => (
                    <li key={entry.id} className="flex items-center gap-3 px-3 py-2">
                      <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="block text-xs text-[var(--text-primary)] truncate">{entry.hours}h · {entry.date}</span>
                        <span className="block text-[11px] text-[var(--text-muted)] truncate">{entry.description || 'Logged time'}</span>
                      </div>
                      <span className={`badge ${entry.isApproved ? 'badge-success' : 'badge-neutral'} shrink-0`}>
                        {entry.isApproved ? 'Approved' : 'Pending'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!loading && project && tab === 'activity' && (
            <div className="space-y-2">
              {(project.activity || []).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-8">No activity recorded for this project yet.</p>
              ) : (
                project.activity.map((event: any) => (
                  <div key={event.id} className="flex items-start gap-2.5">
                    <Activity className="w-3.5 h-3.5 text-[var(--text-muted)] mt-0.5 shrink-0" />
                    <div>
                      <span className="block text-xs text-[var(--text-primary)]">{event.message}</span>
                      <span className="block text-[10px] text-[var(--text-muted)]">
                        {event.type.replace(/_/g, ' ').toLowerCase()} · {new Date(event.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {!loading && project && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <CalendarDays className="w-3.5 h-3.5" /> {project.startDate} → {project.endDate}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="panel-surface rounded-lg p-3">
    <span className="text-[11px] text-[var(--text-muted)]">{label}</span>
    <span className="block text-sm font-semibold text-[var(--text-primary)] mt-0.5">{value}</span>
  </div>
);

const Row: React.FC<{ label: string; value?: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between text-xs">
    <span className="text-[var(--text-muted)]">{label}</span>
    <span className="text-[var(--text-primary)] font-medium">{value || '—'}</span>
  </div>
);
