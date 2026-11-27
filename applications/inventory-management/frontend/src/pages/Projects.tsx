import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  FolderKanban,
  Plus,
  Calendar,
  CheckCircle2,
  Clock,
  TrendingUp,
  AlertTriangle,
  Layers,
  Flag,
} from 'lucide-react';
import type { EnterpriseProject } from '../types';
import { money, date } from '../lib/format';

export default function Projects() {
  const toast = useToast();
  const { data: projectsData, refresh } = useApi(api.projects, []);
  const projects = projectsData?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [newProject, setNewProject] = useState({
    code: '',
    title: '',
    description: '',
    owner: 'Head of Operations',
    status: 'planned' as const,
    health: 'healthy' as const,
    progress_pct: 0,
    budget: 0,
    start_date: new Date().toISOString().slice(0, 10),
    target_date: '',
  });

  const [milestoneModal, setMilestoneModal] = useState<number | null>(null);
  const [newMilestone, setNewMilestone] = useState({ title: '', due_date: '', deliverables: '' });
  const [milestones, setMilestones] = useState<any[]>([]);

  const handleOpenMilestones = async (prjId: number) => {
    setMilestoneModal(prjId);
    try {
      const res = await api.projectMilestones(prjId);
      setMilestones(res.items);
    } catch {
      setMilestones([]);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!milestoneModal || !newMilestone.title) return;
    try {
      await api.createProjectMilestone(milestoneModal, newMilestone);
      toast.show('Milestone registered', 'emerald');
      const res = await api.projectMilestones(milestoneModal);
      setMilestones(res.items);
      setNewMilestone({ title: '', due_date: '', deliverables: '' });
    } catch (err: any) {
      toast.show(err.message || 'Failed to add milestone', 'rose');
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.code || !newProject.title) return;
    try {
      await api.createProject(newProject);
      toast.show('Strategic project initialized', 'emerald');
      setModalOpen(false);
      setNewProject({
        code: '',
        title: '',
        description: '',
        owner: 'Head of Operations',
        status: 'planned',
        health: 'healthy',
        progress_pct: 0,
        budget: 0,
        start_date: new Date().toISOString().slice(0, 10),
        target_date: '',
      });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create project', 'rose');
    }
  };

  const handleUpdateProgress = async (id: number, currentProgress: number) => {
    const next = Math.min(100, currentProgress + 15);
    try {
      await api.updateProject(id, { progress_pct: next, status: next === 100 ? 'completed' : 'active' });
      refresh();
      toast.show(`Project progress advanced to ${next}%`, 'cyan');
    } catch (err: any) {
      toast.show('Failed to update progress', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Projects & Strategic Initiatives</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Portfolio management, deliverables, milestones, budget allocation, and operational health tracking.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Launch Initiative</span>
          </button>
        </div>
      </div>

      {/* Projects Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        {projects.length ? (
          projects.map((p) => (
            <div key={p.id} className="card" style={{ padding: 18, border: '1px solid var(--surface-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-subtle)', fontWeight: 600 }}>{p.code}</span>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--surface-secondary)', marginTop: 2 }}>{p.title}</h3>
                </div>
                <span className={`badge ${p.health === 'healthy' ? 'active' : p.health === 'at_risk' ? 'warning' : 'danger'}`}>
                  {p.health}
                </span>
              </div>

              {p.description ? <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{p.description}</p> : null}

              {/* Progress Bar */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Completion</span>
                  <span style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>{p.progress_pct}%</span>
                </div>
                <div style={{ width: '100%', height: 6, background: 'var(--surface-border)', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{ width: `${p.progress_pct}%`, height: '100%', background: 'var(--accent-amber)', transition: 'width 0.3s ease' }} />
                </div>
              </div>

              {/* Metadata */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11, color: 'var(--text-muted)', paddingTop: 8, borderTop: '1px solid var(--surface-border)' }}>
                <div>Lead: <strong style={{ color: 'var(--text-main)' }}>{p.owner}</strong></div>
                <div>Budget: <strong style={{ color: 'var(--text-main)' }}>{money(p.budget)}</strong></div>
                <div>Target: <strong style={{ color: 'var(--text-main)' }}>{p.target_date ? date(p.target_date) : 'TBD'}</strong></div>
                <div>Status: <strong style={{ color: 'var(--surface-secondary)', textTransform: 'capitalize' }}>{p.status}</strong></div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 8 }}>
                <button className="btn sm ghost" style={{ flex: 1 }} onClick={() => handleOpenMilestones(p.id)}>
                  <Flag size={12} />
                  <span>Milestones</span>
                </button>
                <button className="btn sm" style={{ flex: 1 }} onClick={() => handleUpdateProgress(p.id, p.progress_pct)}>
                  <span>+15% Progress</span>
                </button>
              </div>
            </div>
          ))
        ) : (
          <EmptyState title="No active initiatives" sub="Define and track enterprise expansion programs." />
        )}
      </div>

      {/* New Project Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Initialize Strategic Project">
        <form onSubmit={handleCreateProject} className="form-grid">
          <div className="field">
            <label className="label">Project Code *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. PRJ-WH-EXP"
              value={newProject.code}
              onChange={(e) => setNewProject((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="field">
            <label className="label">Title *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="Initiative title"
              value={newProject.title}
              onChange={(e) => setNewProject((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Project Lead / Owner</label>
            <input
              type="text"
              className="input"
              value={newProject.owner}
              onChange={(e) => setNewProject((prev) => ({ ...prev, owner: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Allocated Budget (₹)</label>
            <input
              type="number"
              className="input"
              value={newProject.budget}
              onChange={(e) => setNewProject((prev) => ({ ...prev, budget: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Target Delivery Date</label>
            <input
              type="date"
              className="input"
              value={newProject.target_date}
              onChange={(e) => setNewProject((prev) => ({ ...prev, target_date: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Strategic Objectives & Deliverables</label>
            <textarea
              className="textarea"
              rows={2}
              value={newProject.description}
              onChange={(e) => setNewProject((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Launch Project</button>
          </div>
        </form>
      </Modal>

      {/* Milestones Drawer / Modal */}
      <Modal open={milestoneModal !== null} onClose={() => setMilestoneModal(null)} title="Milestones & Deliverables">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Create milestone */}
          <form onSubmit={handleCreateMilestone} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input"
              placeholder="Milestone title..."
              style={{ flex: 2, minWidth: 200 }}
              value={newMilestone.title}
              onChange={(e) => setNewMilestone((prev) => ({ ...prev, title: e.target.value }))}
            />
            <input
              type="date"
              className="input"
              style={{ flex: 1, minWidth: 140 }}
              value={newMilestone.due_date}
              onChange={(e) => setNewMilestone((prev) => ({ ...prev, due_date: e.target.value }))}
            />
            <button type="submit" className="btn primary sm">Add</button>
          </form>

          {/* List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
            {milestones.length ? (
              milestones.map((m) => (
                <div key={m.id} className="card" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--surface-secondary)' }}>{m.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target: {m.due_date || 'Pending'}</div>
                  </div>
                  <span className={`badge ${m.status === 'achieved' ? 'active' : 'warning'}`}>{m.status}</span>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: 16, color: 'var(--text-muted)', fontSize: 12 }}>No milestones configured yet.</div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
