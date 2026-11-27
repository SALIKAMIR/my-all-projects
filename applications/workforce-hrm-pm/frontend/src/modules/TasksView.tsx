import React, { useState } from 'react';
// no icons required

interface TasksViewProps {
  tasks: any[];
  projects: any[];
  employees: any[];
  onRefresh: () => void;
}

export const TasksView: React.FC<TasksViewProps> = ({ tasks, projects, employees }) => {
  const [filter, setFilter] = useState('ALL');
  const getProject = (id: string) => projects.find((p) => p.id === id)?.name || 'Project';
  const getAssignee = (id: string) => {
    const e = employees.find((x) => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : 'Unassigned';
  };

  const filtered = filter === 'ALL' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">My tasks</h2>
          <p className="text-xs text-[var(--text-muted)]">Tasks assigned across all projects.</p>
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="input-base w-auto">
          <option value="ALL">All statuses</option>
          <option value="BACKLOG">Backlog</option>
          <option value="TODO">To do</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="IN_REVIEW">In review</option>
          <option value="DONE">Done</option>
          <option value="BLOCKED">Blocked</option>
        </select>
      </div>

      <div className="panel-surface rounded-xl overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Title</th>
              <th>Project</th>
              <th>Assignee</th>
              <th>Status</th>
              <th>Priority</th>
              <th>Due</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-[var(--text-muted)]">No tasks found.</td></tr>
            ) : (
              filtered.map((t) => (
                <tr key={t.id}>
                  <td className="font-medium text-[var(--text-primary)]">{t.title}</td>
                  <td className="text-[var(--text-secondary)]">{getProject(t.projectId)}</td>
                  <td className="text-[var(--text-secondary)]">{getAssignee(t.assigneeId)}</td>
                  <td><span className="badge badge-accent">{t.status}</span></td>
                  <td className="text-[var(--text-secondary)]">{t.priority}</td>
                  <td className="text-[var(--text-secondary)]">{t.dueDate || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};