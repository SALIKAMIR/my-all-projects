import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  Lightbulb,
  Plus,
  ThumbsUp,
  ArrowRight,
  TrendingUp,
  Target,
  Sparkles,
} from 'lucide-react';
import type { InnovationIdea } from '../types';

export default function InnovationLab() {
  const toast = useToast();
  const { data, refresh } = useApi(api.innovationIdeas, []);
  const ideas = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    submitter: 'Product Strategy',
    stage: 'ideation' as const,
    target_timeline: 'Q4 2026',
    impact_score: 8,
    feasibility_score: 8,
    description: '',
    business_case: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title) return;
    try {
      await api.createInnovationIdea(form);
      toast.show('Innovation idea registered in pipeline', 'emerald');
      setModalOpen(false);
      setForm({ title: '', submitter: 'Product Strategy', stage: 'ideation', target_timeline: 'Q4 2026', impact_score: 8, feasibility_score: 8, description: '', business_case: '' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to submit proposal', 'rose');
    }
  };

  const handleVote = async (id: number) => {
    try {
      await api.voteInnovationIdea(id);
      refresh();
      toast.show('Support vote recorded', 'cyan');
    } catch (err: any) {
      toast.show('Vote failed', 'rose');
    }
  };

  const handlePromoteToProject = async (id: number) => {
    try {
      const res = await api.convertIdeaToProject(id);
      toast.show(`Promoted to active Project: ${res.project_code}`, 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Promotion failed', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Product & Innovation Lab</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            R&D pipeline, product prototype tracking, feasibility scoring, and initiative-to-project conversion.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Submit Proposal</span>
          </button>
        </div>
      </div>

      {/* Idea Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {ideas.length ? (
          ideas.map((idea) => (
            <div
              key={idea.id}
              className="card"
              style={{
                padding: 18,
                border: '1px solid var(--surface-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span className={`badge ${idea.stage === 'adopted' ? 'active' : idea.stage === 'prototyping' ? 'warning' : 'neutral'}`}>
                  {idea.stage.toUpperCase()}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target: {idea.target_timeline}</span>
              </div>

              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--surface-secondary)', lineHeight: 1.3 }}>{idea.title}</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{idea.description}</p>
              </div>

              {idea.business_case ? (
                <div style={{ padding: 10, background: 'var(--surface-subtle)', borderRadius: 6, fontSize: 11, color: 'var(--text-main)', lineHeight: 1.4 }}>
                  <strong>Business Case:</strong> {idea.business_case}
                </div>
              ) : null}

              {/* Score Badges */}
              <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--text-muted)' }}>
                <div>Impact: <strong style={{ color: 'var(--surface-secondary)' }}>{idea.impact_score}/10</strong></div>
                <div>Feasibility: <strong style={{ color: 'var(--surface-secondary)' }}>{idea.feasibility_score}/10</strong></div>
                <div>Proponent: <strong style={{ color: 'var(--text-main)' }}>{idea.submitter}</strong></div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--surface-border)' }}>
                <button className="btn sm ghost" onClick={() => handleVote(idea.id)}>
                  <ThumbsUp size={12} />
                  <span>Endorse ({idea.votes_count})</span>
                </button>
                {idea.stage !== 'adopted' ? (
                  <button className="btn sm primary" onClick={() => handlePromoteToProject(idea.id)}>
                    <span>Convert to Project</span>
                    <ArrowRight size={12} />
                  </button>
                ) : (
                  <span style={{ fontSize: 11, color: '#16A34A', fontWeight: 600 }}>Active Enterprise Project</span>
                )}
              </div>
            </div>
          ))
        ) : (
          <EmptyState title="No active proposals" sub="Encourage cross-department innovation proposals." />
        )}
      </div>

      {/* New Idea Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Innovation Proposal">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field span-2">
            <label className="label">Proposal Title *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Dynamic Safety Stock Algorithmic Balancing"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Proponent / Department</label>
            <input
              type="text"
              className="input"
              value={form.submitter}
              onChange={(e) => setForm((prev) => ({ ...prev, submitter: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Target Horizon</label>
            <input
              type="text"
              className="input"
              value={form.target_timeline}
              onChange={(e) => setForm((prev) => ({ ...prev, target_timeline: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Impact Score (1-10)</label>
            <input
              type="number"
              min={1}
              max={10}
              className="input"
              value={form.impact_score}
              onChange={(e) => setForm((prev) => ({ ...prev, impact_score: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Feasibility Score (1-10)</label>
            <input
              type="number"
              min={1}
              max={10}
              className="input"
              value={form.feasibility_score}
              onChange={(e) => setForm((prev) => ({ ...prev, feasibility_score: Number(e.target.value) }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Concept Summary</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Business Case & Estimated ROI</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Anticipated cost savings, throughput increase, or market advantage..."
              value={form.business_case}
              onChange={(e) => setForm((prev) => ({ ...prev, business_case: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Register Proposal</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
