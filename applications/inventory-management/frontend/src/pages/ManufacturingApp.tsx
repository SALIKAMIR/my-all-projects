import { useState, type FormEvent } from 'react';
import { Layers, Factory, ArrowDownRight, Plus, RefreshCw, AlertTriangle } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { money } from '../lib/format';
import { Badge, ErrorNote, Modal, Panel, SkeletonRows, Stat } from '../components/ui';
import { useToast } from '../components/Toast';
import type { RawMaterial, RawMaterialUsage } from '../types';

export default function ManufacturingApp() {
  const toast = useToast();
  const { data, loading, error, reload } = useApi(api.manufacturing, []);

  const [openMatModal, setOpenMatModal] = useState(false);
  const [matForm, setMatForm] = useState({ material_code: '', name: '', category: 'Fabric', unit: 'meter', current_stock: 100, reorder_level: 20, cost_per_unit: 150 });

  const [openConsumeModal, setOpenConsumeModal] = useState(false);
  const [consumeForm, setConsumeForm] = useState({ material_id: 1, quantity_used: 10, wastage_qty: 1, reason: 'Production Batch A', reference: 'BATCH-2026' });

  const handleCreateMat = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.createRawMaterial(matForm);
      toast.push('Raw material SKU registered', 'success');
      setOpenMatModal(false);
      reload();
    } catch (err: any) {
      toast.push(err.message || 'Failed to add material', 'error');
    }
  };

  const handleConsume = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.consumeRawMaterial(consumeForm);
      toast.push('Material consumption logged & deducted from inventory', 'success');
      setOpenConsumeModal(false);
      reload();
    } catch (err: any) {
      toast.push(err.message || 'Failed to consume material', 'error');
    }
  };

  if (loading && !data) return <SkeletonRows rows={4} height={120} />;
  if (error && !data) return <ErrorNote message={error} onRetry={reload} />;

  return (
    <div className="page">
      <div className="hero">
        <div className="between" style={{ alignItems: 'flex-start', gap: 20 }}>
          <div>
            <h2>Raw Material Tracking & Assembly Consumption</h2>
            <p>
              Monitor raw fabrics, components, manufacturing consumption runs, and material wastage ledgers.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-cyan" onClick={() => setOpenMatModal(true)}>
              <Plus size={16} /> New Material SKU
            </button>
            <button className="btn btn-rose" onClick={() => setOpenConsumeModal(true)}>
              <ArrowDownRight size={16} /> Issue to Production
            </button>
          </div>
        </div>
      </div>

      <div className="stats-grid">
        <Stat label="Raw Materials Tracked" value={data?.summary?.total_materials || 0} sub="Active items" tone="cyan" />
        <Stat label="Total Raw Material Valuation" value={money(data?.summary?.total_valuation || 0)} sub="Asset value at cost" tone="emerald" />
        <Stat label="Low Stock Materials" value={data?.summary?.low_materials || 0} sub="Below replenishment level" tone="amber" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 20 }}>
        <Panel title="Raw Material Stock Ledger">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Material Name</th>
                  <th>Category</th>
                  <th>Stock on Hand</th>
                  <th>Cost / Unit</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data?.items?.map((m) => (
                  <tr key={m.id}>
                    <td><b style={{ fontFamily: 'var(--font-mono)' }}>{m.material_code}</b></td>
                    <td><b>{m.name}</b></td>
                    <td><Badge tone="cyan">{m.category}</Badge></td>
                    <td><b>{m.current_stock}</b> {m.unit}</td>
                    <td>{money(m.cost_per_unit)}</td>
                    <td><Badge tone={m.current_stock <= m.reorder_level ? 'rose' : 'emerald'}>{m.current_stock <= m.reorder_level ? 'Low Stock' : 'Adequate'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Recent Production Usage Logs">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Material</th>
                  <th>Quantity Used</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {data?.usageHistory?.map((u, i) => (
                  <tr key={i}>
                    <td>{u.recorded_at.slice(0, 10)}</td>
                    <td><b>{u.material_name}</b></td>
                    <td style={{ color: 'var(--rose)', fontWeight: 700 }}>-{u.quantity_used} {u.unit}</td>
                    <td>{u.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* Modal Material */}
      <Modal open={openMatModal} title="Register Raw Material" onClose={() => setOpenMatModal(false)}>
        <form onSubmit={handleCreateMat} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Material Code *</label>
              <input className="input" required placeholder="e.g. RAW-COT-01" value={matForm.material_code} onChange={(e) => setMatForm({ ...matForm, material_code: e.target.value })} />
            </div>
            <div>
              <label className="label">Material Name *</label>
              <input className="input" required placeholder="e.g. 100% Combed Cotton Fabric" value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Category</label>
              <input className="input" value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} />
            </div>
            <div>
              <label className="label">Unit of Measure</label>
              <input className="input" placeholder="meter, kg, roll" value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Initial Stock</label>
              <input type="number" className="input" value={matForm.current_stock} onChange={(e) => setMatForm({ ...matForm, current_stock: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Cost per Unit (₹)</label>
              <input type="number" className="input" value={matForm.cost_per_unit} onChange={(e) => setMatForm({ ...matForm, cost_per_unit: Number(e.target.value) })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpenMatModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-cyan">Save Material</button>
          </div>
        </form>
      </Modal>

      {/* Modal Issue to Production */}
      <Modal open={openConsumeModal} title="Issue Material to Production" onClose={() => setOpenConsumeModal(false)}>
        <form onSubmit={handleConsume} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Raw Material *</label>
            <select className="input" value={consumeForm.material_id} onChange={(e) => setConsumeForm({ ...consumeForm, material_id: Number(e.target.value) })}>
              {data?.items?.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.material_code}) — Available: {m.current_stock} {m.unit}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="label">Quantity Used *</label>
              <input type="number" required className="input" value={consumeForm.quantity_used} onChange={(e) => setConsumeForm({ ...consumeForm, quantity_used: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label">Wastage / Scrap Qty</label>
              <input type="number" className="input" value={consumeForm.wastage_qty} onChange={(e) => setConsumeForm({ ...consumeForm, wastage_qty: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">Production Run / Reason</label>
            <input className="input" placeholder="e.g. Production Run 44 - Men's Polos" value={consumeForm.reason} onChange={(e) => setConsumeForm({ ...consumeForm, reason: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setOpenConsumeModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-rose">Confirm Consumption</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
