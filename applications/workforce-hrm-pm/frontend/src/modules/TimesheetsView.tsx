import React, { useState } from 'react';
import { Plus, Clock } from 'lucide-react';
import { apiRequest } from '../services/api';

interface TimesheetsViewProps {
  timeEntries: any[];
  projects: any[];
  tasks: any[];
  employees: any[];
  onRefresh: () => void;
}

export const TimesheetsView: React.FC<TimesheetsViewProps> = ({
  timeEntries,
  projects,
  employees,
  onRefresh,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id || 'proj-01');
  const [employeeId, setEmployeeId] = useState(employees[0]?.id || 'emp-01');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [hours, setHours] = useState('4.0');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const totalLoggedHours = timeEntries.reduce((acc, t) => acc + (Number(t.hours) || 0), 0);
  const avgHours = timeEntries.length > 0 ? (totalLoggedHours / timeEntries.length).toFixed(1) : '0.0';

  const handleCreateTimeEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/timesheets', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          taskId: undefined,
          employeeId,
          date,
          hours: Number(hours),
          description,
        }),
      });
      setShowAddModal(false);
      setDescription('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to submit timesheet entry');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Timesheets & work hours</h2>
          <p className="text-xs text-[var(--text-muted)]">Task-level time contributions and billable project hours.</p>
        </div>

        <button onClick={() => setShowAddModal(true)} className="btn-base btn-primary">
          <Plus className="w-4 h-4" />
          Log time entry
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Total project hours</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">{totalLoggedHours} hrs</div>
          <span className="text-[11px] text-[var(--accent)] font-medium">Logged across all projects</span>
        </div>

        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Logged entries</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">{timeEntries.length}</div>
          <span className="text-[11px] text-[var(--text-muted)]">Verified individual entries</span>
        </div>

        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Avg hours per entry</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">{avgHours} hrs</div>
          <span className="text-[11px] text-[var(--text-muted)]">Daily productivity index</span>
        </div>
      </div>

      <div className="panel-surface rounded-xl overflow-hidden">
        <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" />
            Timesheet history
          </h3>
          <span className="text-xs text-[var(--text-muted)]">{timeEntries.length} entries</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-clean">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>Project</th>
                <th>Description</th>
                <th>Approval</th>
                <th className="text-right">Hours</th>
              </tr>
            </thead>
            <tbody>
              {timeEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[var(--text-muted)]">
                    No timesheet entries recorded yet.
                  </td>
                </tr>
              ) : (
                timeEntries.map((entry) => {
                  const emp = employees.find((e) => e.id === entry.employeeId);
                  const proj = projects.find((p) => p.id === entry.projectId);

                  return (
                    <tr key={entry.id}>
                      <td className="font-mono text-[var(--text-secondary)]">{entry.date}</td>
                      <td>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {emp ? `${emp.firstName} ${emp.lastName}` : entry.employeeId}
                        </span>
                      </td>
                      <td className="text-[var(--text-secondary)]">
                        {proj ? `${proj.name} (${proj.code})` : entry.projectId}
                      </td>
                      <td className="text-[var(--text-muted)] max-w-sm truncate">
                        {entry.description || 'General operational work'}
                      </td>
                      <td>
                        <span className={`badge ${entry.isApproved ? 'badge-success' : 'badge-neutral'}`}>
                          {entry.isApproved ? 'Approved' : 'Submitted'}
                        </span>
                      </td>
                      <td className="text-right font-bold text-[var(--text-primary)]">{entry.hours} hrs</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-panel">
            <div className="modal-header">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Log timesheet hours</h3>
              <button onClick={() => setShowAddModal(false)} className="btn-base btn-ghost btn-xs">
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateTimeEntry} className="space-y-4">
              <div className="modal-body">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Project</label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="input-base"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Employee</label>
                  <select
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="input-base"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="input-base"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Hours logged</label>
                    <input
                      type="number"
                      step="0.5"
                      required
                      value={hours}
                      onChange={(e) => setHours(e.target.value)}
                      className="input-base"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Work description</label>
                  <textarea
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Summary of deliverables worked on…"
                    className="input-base"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-base btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-base btn-primary">
                  {loading ? 'Submitting…' : 'Log hours'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
