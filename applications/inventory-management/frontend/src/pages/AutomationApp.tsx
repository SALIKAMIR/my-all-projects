import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { dateTime } from '../lib/format';
import { Panel, Modal, EmptyState } from '../components/ui';
import type { AutomationRule } from '../types';

export default function AutomationApp() {
  const toast = useToast();
  const { data, loading, refresh } = useApi(api.automations, []);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    trigger_type: 'low_stock',
    trigger_condition: 'stock <= reorder_level',
    action_type: 'generate_po_draft',
    action_payload: '{"supplier_preferred": true}',
    is_enabled: 1,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rules = data?.items || [];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.show('Rule title is required.', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.createAutomation(form);
      toast.show('Deterministic workflow rule established.', 'emerald');
      setModalOpen(false);
      setForm({
        title: '',
        trigger_type: 'low_stock',
        trigger_condition: 'stock <= reorder_level',
        action_type: 'generate_po_draft',
        action_payload: '{"supplier_preferred": true}',
        is_enabled: 1,
      });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create automation rule', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecute = async (id: number) => {
    try {
      const res = await api.runAutomation(id);
      toast.show(res.message, 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Execution failed', 'rose');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteAutomation(id);
      toast.show('Workflow rule removed.', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to delete rule', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Deterministic Workflow Engine</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Rule-based, explainable automation triggers for inventory replenishment, exception alerts, and dispatch verifications. (No AI black boxes).
          </p>
        </div>

        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Create Workflow Rule</span>
          </button>
        </div>
      </div>

      {/* Rules Listing */}
      <Panel title={`Configured Automation Rules (${rules.length})`} flush>
        {rules.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Rule Name</th>
                  <th>Trigger Event</th>
                  <th>Condition Expression</th>
                  <th>Deterministic Action</th>
                  <th>Last Execution</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar-emoji">⚡</div>
                        <div style={{ fontWeight: 600 }}>{r.title}</div>
                      </div>
                    </td>
                    <td>
                      <span className="badge" style={{ fontFamily: 'var(--font-mono)' }}>{r.trigger_type}</span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
                      {r.trigger_condition}
                    </td>
                    <td>
                      <span className="badge active">{r.action_type}</span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {r.last_run_at ? dateTime(r.last_run_at) : 'Never executed'}
                    </td>
                    <td>
                      <span className={`badge ${r.is_enabled ? 'active' : 'neutral'}`}>
                        {r.is_enabled ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button className="btn sm" onClick={() => handleExecute(r.id)} title="Manually Trigger Rule">
                          <Play size={12} />
                          <span>Run Now</span>
                        </button>
                        <button className="btn sm icon danger" onClick={() => handleDelete(r.id)} title="Delete Rule">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={<Zap size={32} />}
            title="No Automation Rules Defined"
            sub="Create rules to trigger automatic purchase drafts or operational alerts when stock drops below minimum safety thresholds."
            action={
              <button className="btn sm primary" onClick={() => setModalOpen(true)}>
                <Plus size={13} />
                <span>Define Workflow Rule</span>
              </button>
            }
          />
        )}
      </Panel>

      {/* New Rule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Define Deterministic Automation Rule"
        sub="Specify trigger event, boundary condition, and subsequent business action."
        size="md"
        footer={
          <>
            <button className="btn" onClick={() => setModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Deploy Rule'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field span-2">
            <label className="label">Workflow Rule Name *</label>
            <input
              type="text"
              required
              className="input"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Auto-Draft PO on Critical Reorder Threshold"
            />
          </div>

          <div className="field">
            <label className="label">Trigger Condition</label>
            <select
              className="select"
              value={form.trigger_type}
              onChange={(e) => setForm((p) => ({ ...p, trigger_type: e.target.value }))}
            >
              <option value="low_stock">Inventory Threshold Breached</option>
              <option value="purchase_received">Purchase Order Received</option>
              <option value="transfer_dispatched">Inter-Warehouse Transfer Dispatched</option>
              <option value="reconciliation_completed">Stock Reconciliation Committed</option>
            </select>
          </div>

          <div className="field">
            <label className="label">Action to Execute</label>
            <select
              className="select"
              value={form.action_type}
              onChange={(e) => setForm((p) => ({ ...p, action_type: e.target.value }))}
            >
              <option value="generate_po_draft">Generate Draft Purchase Order</option>
              <option value="generate_operational_alert">Log Exception Alert in Command Center</option>
              <option value="notify_supervisor">Create Pending Operational Task</option>
            </select>
          </div>

          <div className="field span-2">
            <label className="label">Condition Logic Expression</label>
            <input
              type="text"
              className="input"
              value={form.trigger_condition}
              onChange={(e) => setForm((p) => ({ ...p, trigger_condition: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
