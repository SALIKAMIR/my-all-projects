import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  Compass,
  Plus,
  Eye,
  TrendingUp,
  Tag,
  Building,
  AlertCircle,
} from 'lucide-react';
import type { MarketCompetitor, MarketObservation } from '../types';
import { date } from '../lib/format';

export default function MarketObservatory() {
  const toast = useToast();
  const { data: compData, refresh: refreshComp } = useApi(api.competitors, []);
  const { data: obsData, refresh: refreshObs } = useApi(api.marketObservations, []);

  const competitors = compData?.items || [];
  const observations = obsData?.items || [];

  const [compModal, setCompModal] = useState(false);
  const [obsModal, setObsModal] = useState(false);

  const [newComp, setNewComp] = useState({
    name: '',
    market_position: 'Direct Challenger',
    product_overlap: 'Master Rolls & Synthetic Fabrics',
    pricing_tier: 'mid' as const,
    strengths: '',
    weaknesses: '',
    notes: '',
  });

  const [newObs, setNewObs] = useState({
    competitor_id: undefined as number | undefined,
    title: '',
    category: 'pricing',
    observation_date: new Date().toISOString().slice(0, 10),
    impact_assessment: 'medium' as const,
    details: '',
  });

  const handleCreateComp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComp.name) return;
    try {
      await api.createCompetitor(newComp);
      toast.show('Competitor added to watch list', 'emerald');
      setCompModal(false);
      setNewComp({ name: '', market_position: 'Direct Challenger', product_overlap: '', pricing_tier: 'mid', strengths: '', weaknesses: '', notes: '' });
      refreshComp();
    } catch (err: any) {
      toast.show(err.message || 'Failed to add competitor', 'rose');
    }
  };

  const handleCreateObs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newObs.title) return;
    try {
      await api.createMarketObservation(newObs);
      toast.show('Market observation logged', 'emerald');
      setObsModal(false);
      setNewObs({ competitor_id: undefined, title: '', category: 'pricing', observation_date: new Date().toISOString().slice(0, 10), impact_assessment: 'medium', details: '' });
      refreshObs();
    } catch (err: any) {
      toast.show(err.message || 'Failed to log observation', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Market & Research Observatory</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Empirical competitor intelligence, raw material benchmark pricing, and market share observations.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm" onClick={() => setCompModal(true)}>
            <Plus size={14} />
            <span>Add Competitor</span>
          </button>
          <button className="btn sm primary" onClick={() => setObsModal(true)}>
            <Plus size={14} />
            <span>Record Observation</span>
          </button>
        </div>
      </div>

      {/* Competitors List */}
      <Panel title={`Tracked Market Participants (${competitors.length})`} flush>
        {competitors.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Competitor Name</th>
                  <th>Position</th>
                  <th>Pricing Tier</th>
                  <th>Catalog Overlap</th>
                  <th>Key Strengths & Differentiators</th>
                </tr>
              </thead>
              <tbody>
                {competitors.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>{c.name}</td>
                    <td><span className="badge">{c.market_position}</span></td>
                    <td>
                      <span className={`badge ${c.pricing_tier === 'premium' ? 'warning' : 'active'}`}>
                        {c.pricing_tier.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>{c.product_overlap || 'General Textiles'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.strengths || 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No competitors registered" sub="Maintain an objective directory of market participants." />
        )}
      </Panel>

      {/* Observations Timeline */}
      <Panel title={`Empirical Market Observations (${observations.length})`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {observations.length ? (
            observations.map((obs) => (
              <div key={obs.id} className="card" style={{ padding: 14, borderLeft: '3px solid var(--accent-amber)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700, color: 'var(--surface-secondary)' }}>{obs.title}</h4>
                    <span className={`badge ${obs.impact_assessment === 'high' ? 'danger' : 'active'}`}>
                      {obs.impact_assessment.toUpperCase()} IMPACT
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{date(obs.observation_date)}</span>
                </div>
                {obs.details ? <p style={{ fontSize: 12, color: 'var(--text-main)', marginTop: 4 }}>{obs.details}</p> : null}
              </div>
            ))
          ) : (
            <EmptyState title="No recorded observations" sub="Document competitor price shifts and product launches." />
          )}
        </div>
      </Panel>

      {/* Add Competitor Modal */}
      <Modal open={compModal} onClose={() => setCompModal(false)} title="Track Market Participant">
        <form onSubmit={handleCreateComp} className="form-grid">
          <div className="field">
            <label className="label">Company Name *</label>
            <input
              type="text"
              className="input"
              required
              value={newComp.name}
              onChange={(e) => setNewComp((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Positioning</label>
            <input
              type="text"
              className="input"
              value={newComp.market_position}
              onChange={(e) => setNewComp((prev) => ({ ...prev, market_position: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Pricing Tier</label>
            <select
              className="select"
              value={newComp.pricing_tier}
              onChange={(e) => setNewComp((prev) => ({ ...prev, pricing_tier: e.target.value as any }))}
            >
              <option value="economy">Economy / Discount</option>
              <option value="mid">Mid-Market</option>
              <option value="premium">Premium / Luxury</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Product Overlap</label>
            <input
              type="text"
              className="input"
              value={newComp.product_overlap}
              onChange={(e) => setNewComp((prev) => ({ ...prev, product_overlap: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Strengths & Competitive Advantage</label>
            <textarea
              className="textarea"
              rows={2}
              value={newComp.strengths}
              onChange={(e) => setNewComp((prev) => ({ ...prev, strengths: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setCompModal(false)}>Cancel</button>
            <button type="submit" className="btn primary">Save Competitor</button>
          </div>
        </form>
      </Modal>

      {/* Add Observation Modal */}
      <Modal open={obsModal} onClose={() => setObsModal(false)} title="Record Market Shift Observation">
        <form onSubmit={handleCreateObs} className="form-grid">
          <div className="field span-2">
            <label className="label">Observation Headline *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Major discount campaign on pure silk yardage"
              value={newObs.title}
              onChange={(e) => setNewObs((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Impact Level</label>
            <select
              className="select"
              value={newObs.impact_assessment}
              onChange={(e) => setNewObs((prev) => ({ ...prev, impact_assessment: e.target.value as any }))}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High Strategic Relevance</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Date Noted</label>
            <input
              type="date"
              className="input"
              value={newObs.observation_date}
              onChange={(e) => setNewObs((prev) => ({ ...prev, observation_date: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Analytical Details & Tactical Impact</label>
            <textarea
              className="textarea"
              rows={3}
              value={newObs.details}
              onChange={(e) => setNewObs((prev) => ({ ...prev, details: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setObsModal(false)}>Cancel</button>
            <button type="submit" className="btn primary">Record Observation</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
