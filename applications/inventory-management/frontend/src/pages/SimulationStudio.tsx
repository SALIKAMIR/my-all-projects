import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  Sliders,
  Plus,
  Play,
  TrendingUp,
  AlertTriangle,
  RotateCcw,
  BarChart2,
  Trash2,
} from 'lucide-react';
import type { BusinessScenario } from '../types';
import { money, int } from '../lib/format';

export default function SimulationStudio() {
  const toast = useToast();
  const { data, refresh } = useApi(api.scenarios, []);
  const scenarios = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    scenario_type: 'demand_surge' as const,
    demand_shift_pct: 20,
    cost_inflation_pct: 5,
    price_adjustment_pct: 5,
    supplier_delay_days: 7,
    description: '',
  });

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name) return;
    try {
      await api.createScenario(form);
      toast.show('Isolated simulation executed & saved', 'emerald');
      setModalOpen(false);
      setForm({
        name: '',
        scenario_type: 'demand_surge',
        demand_shift_pct: 20,
        cost_inflation_pct: 5,
        price_adjustment_pct: 5,
        supplier_delay_days: 7,
        description: '',
      });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Simulation failed', 'rose');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteScenario(id);
      toast.show('Scenario purged from sandbox', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show('Failed to remove scenario', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Scenario & Simulation Studio</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Deterministic what-if business modelling across demand shifts, cost inflation, and supply chain disruptions.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>New Simulation</span>
          </button>
        </div>
      </div>

      {/* Safety Note banner */}
      <div className="card" style={{ padding: '12px 16px', background: 'var(--surface-subtle)', borderLeft: '4px solid var(--surface-secondary)', fontSize: 12, color: 'var(--text-muted)' }}>
        <strong style={{ color: 'var(--surface-secondary)' }}>Sandbox Isolation Guarantee:</strong> Simulations run strictly within isolated mathematical models against read-only operational aggregates. Actual inventory balances, financial ledgers, and transactions remain completely immutable.
      </div>

      {/* Scenarios Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {scenarios.length ? (
          scenarios.map((sc) => {
            let res: any = {};
            try {
              res = JSON.parse(sc.simulation_results);
            } catch {
              res = {};
            }
            return (
              <div key={sc.id} className="card" style={{ padding: 18, border: '1px solid var(--surface-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--surface-secondary)' }}>{sc.name}</h3>
                  <button className="btn sm icon danger" onClick={() => handleDelete(sc.id)} title="Delete Scenario">
                    <Trash2 size={13} />
                  </button>
                </div>

                {sc.description ? <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sc.description}</p> : null}

                {/* Input Parameters */}
                <div style={{ padding: 10, background: 'var(--bg-primary)', borderRadius: 6, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11, color: 'var(--text-muted)' }}>
                  <div>Demand Shift: <strong style={{ color: 'var(--text-main)' }}>{sc.demand_shift_pct > 0 ? `+${sc.demand_shift_pct}%` : `${sc.demand_shift_pct}%`}</strong></div>
                  <div>Cost Inflation: <strong style={{ color: 'var(--text-main)' }}>+{sc.cost_inflation_pct}%</strong></div>
                  <div>Price Adj: <strong style={{ color: 'var(--text-main)' }}>+{sc.price_adjustment_pct}%</strong></div>
                  <div>Supplier Delay: <strong style={{ color: 'var(--text-main)' }}>{sc.supplier_delay_days} days</strong></div>
                </div>

                {/* Simulated Outcome */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8, borderTop: '1px solid var(--surface-border)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--surface-secondary)' }}>PROJECTION RESULTS</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Simulated Stock Units:</span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{int(res.simulated_stock_units || 0)} pcs</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Projected Valuation:</span>
                    <strong style={{ fontFamily: 'var(--font-mono)' }}>{money(res.simulated_inventory_val || 0)}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Margin Net Delta:</span>
                    <strong style={{ color: res.margin_impact_pct >= 0 ? 'var(--teal)' : 'var(--rose)' }}>
                      {res.margin_impact_pct >= 0 ? `+${res.margin_impact_pct}%` : `${res.margin_impact_pct}%`}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Supply Chain Risk:</span>
                    <span className={`badge ${res.service_risk_level === 'High' ? 'danger' : res.service_risk_level === 'Moderate' ? 'warning' : 'active'}`}>
                      {res.service_risk_level || 'Low'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <EmptyState title="No simulation scenarios" sub="Model volatile market stress-tests without touching live operational data." />
        )}
      </div>

      {/* New Simulation Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Configure Business Stress-Test Simulation">
        <form onSubmit={handleSimulate} className="form-grid">
          <div className="field span-2">
            <label className="label">Scenario Name *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Q4 Festive Rush + 10% Raw Silk Surcharge"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Demand Shift (% change)</label>
            <input
              type="number"
              className="input"
              value={form.demand_shift_pct}
              onChange={(e) => setForm((prev) => ({ ...prev, demand_shift_pct: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Cost Inflation (% rise)</label>
            <input
              type="number"
              className="input"
              value={form.cost_inflation_pct}
              onChange={(e) => setForm((prev) => ({ ...prev, cost_inflation_pct: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Selling Price Revision (%)</label>
            <input
              type="number"
              className="input"
              value={form.price_adjustment_pct}
              onChange={(e) => setForm((prev) => ({ ...prev, price_adjustment_pct: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Supplier Inward Delay (Days)</label>
            <input
              type="number"
              className="input"
              value={form.supplier_delay_days}
              onChange={(e) => setForm((prev) => ({ ...prev, supplier_delay_days: Number(e.target.value) }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Scenario Assumptions & Objectives</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Execute Model</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
