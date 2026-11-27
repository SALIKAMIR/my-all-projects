import React, { useState } from 'react';
import { Plus, Search, DollarSign, Users, Briefcase } from 'lucide-react';
import { apiRequest } from '../services/api';
import { ProjectWorkspace } from '../components/ProjectWorkspace';

interface ProjectsViewProps {
  projects: any[];
  employees: any[];
  onRefresh: () => void;
  onSelectProject?: (projId: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  employees,
  onRefresh,
  onSelectProject,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('500000');
  const [managerId, setManagerId] = useState(employees[0]?.id || 'emp-01');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(Date.now() + 86400000 * 90).toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const filteredProjects = projects.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.code.toLowerCase().includes(search.toLowerCase())
  );

  const stats = {
    active: projects.filter((p) => p.status === 'ACTIVE').length,
    planning: projects.filter((p) => p.status === 'PLANNING').length,
    completed: projects.filter((p) => p.status === 'COMPLETED').length,
    totalBudget: projects.reduce((acc, p) => acc + (Number(p.budget) || 0), 0),
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/projects', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code,
          description,
          budget: Number(budget),
          managerId,
          startDate,
          endDate,
        }),
      });
      setShowAddModal(false);
      setName('');
      setCode('');
      setDescription('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to create project');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Project portfolio</h2>
          <p className="text-xs text-[var(--text-muted)]">{projects.length} projects · {stats.active} active · ₹{stats.totalBudget.toLocaleString('en-IN')} total budget</p>
        </div>

        <button onClick={() => setShowAddModal(true)} className="btn-base btn-primary">
          <Plus className="w-4 h-4" />
          New project
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="panel-elevated rounded-xl p-8 text-center">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
            <Briefcase className="w-5 h-5 text-[var(--text-muted)]" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">No projects yet</h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">Create the first project to start tracking deliverables and budgets.</p>
          <button onClick={() => setShowAddModal(true)} className="btn-base btn-primary mt-4">
            <Plus className="w-4 h-4" />
            New project
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects by title or code…"
              className="input-base w-full md:max-w-md pl-9"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => {
              const mgr = employees.find((e) => e.id === proj.managerId);
              return (
                <div
                  key={proj.id}
                  onClick={() => {
                    setSelectedProjectId(proj.id);
                    onSelectProject?.(proj.id);
                  }}
                  className="panel-elevated rounded-xl p-5 cursor-pointer transition hover:border-[var(--accent-soft-strong)]"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface-3)] text-[var(--text-secondary)] font-semibold border border-[var(--border-subtle)]">
                      {proj.code}
                    </span>
                    <span className={`badge ${proj.status === 'ACTIVE' ? 'badge-success' : proj.status === 'PLANNING' ? 'badge-info' : 'badge-neutral'}`}>
                      {proj.status}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">{proj.name}</h3>
                  <p className="text-xs text-[var(--text-muted)] mt-1 line-clamp-2">{proj.description || 'No description provided.'}</p>

                  <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                        <DollarSign className="w-3.5 h-3.5" />
                        Allocated budget
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">₹{(proj.budget || 0).toLocaleString('en-IN')}</span>
                    </div>

                    <div className="flex justify-between">
                      <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                        <Users className="w-3.5 h-3.5" />
                        Project lead
                      </span>
                      <span className="font-medium text-[var(--text-primary)]">{mgr ? `${mgr.firstName} ${mgr.lastName}` : 'Unassigned'}</span>
                    </div>

                    <div className="flex justify-between text-[var(--text-muted)] text-[11px]">
                      <span>Timeline</span>
                      <span>{proj.startDate} → {proj.endDate}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <ProjectWorkspace
        projectId={selectedProjectId}
        onClose={() => setSelectedProjectId(null)}
        onRefresh={onRefresh}
      />

      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-panel max-w-lg">
            <div className="modal-header">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Create new project</h3>
              <button onClick={() => setShowAddModal(false)} className="btn-base btn-ghost btn-xs">
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="modal-body">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Project name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Next-Gen Mobile App Rollout"
                    className="input-base"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Project code</label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="e.g. PRJ-002"
                      className="input-base uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Total budget (INR)</label>
                    <input
                      type="number"
                      required
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="input-base"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Project manager</label>
                  <select
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    className="input-base"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.designation})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Start date</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="input-base"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Target end date</label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="input-base"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Goals, deliverables and architecture objectives…"
                    className="input-base"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-base btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-base btn-primary">
                  {loading ? 'Creating…' : 'Launch project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
