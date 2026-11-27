import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  FileCheck,
  Plus,
  Calendar,
  AlertTriangle,
  Building,
  CheckCircle,
  FileSignature,
} from 'lucide-react';
import type { EnterpriseContract } from '../types';
import { money, date } from '../lib/format';

export default function Contracts() {
  const toast = useToast();
  const { data, refresh } = useApi(api.contracts, []);
  const contracts = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    contract_number: '',
    title: '',
    counterparty: '',
    category: 'Vendor',
    value: 0,
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    renewal_terms: 'Auto-renews for 12 months with 60-day notice',
    obligations: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.contract_number || !form.title || !form.counterparty) return;
    try {
      await api.createContract(form);
      toast.show('Master contract registered', 'emerald');
      setModalOpen(false);
      setForm({
        contract_number: '',
        title: '',
        counterparty: '',
        category: 'Vendor',
        value: 0,
        start_date: new Date().toISOString().slice(0, 10),
        end_date: '',
        renewal_terms: 'Auto-renews for 12 months with 60-day notice',
        obligations: '',
      });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to record contract', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Contracts & Commitments</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Master supply agreements, freight contracts, SLA obligations, and renewal deadlines.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Register Contract</span>
          </button>
        </div>
      </div>

      {/* Contract Table */}
      <Panel title={`Active Agreements (${contracts.length})`} flush>
        {contracts.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Contract ID</th>
                  <th>Agreement Title</th>
                  <th>Counterparty</th>
                  <th>Category</th>
                  <th className="num">Contract Value</th>
                  <th>Validity Period</th>
                  <th>Renewal Protocol</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {contracts.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 12, color: 'var(--accent-amber)' }}>
                      {c.contract_number}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--surface-secondary)', fontSize: 13 }}>{c.title}</div>
                      {c.obligations ? <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.obligations}</div> : null}
                    </td>
                    <td style={{ fontWeight: 500 }}>{c.counterparty}</td>
                    <td><span className="badge">{c.category}</span></td>
                    <td className="num" style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                      {money(c.value)}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {c.start_date ? date(c.start_date) : 'N/A'} → {c.end_date ? date(c.end_date) : 'Indefinite'}
                    </td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.renewal_terms || 'Standard'}</td>
                    <td>
                      <span className={`badge ${c.status === 'active' ? 'active' : 'warning'}`}>
                        {c.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No active contracts registered" sub="Track supplier and logistics legal commitments." />
        )}
      </Panel>

      {/* New Contract Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Enterprise Contract / SLA">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field">
            <label className="label">Contract Code / Reference *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. CNT-SUP-2026"
              value={form.contract_number}
              onChange={(e) => setForm((prev) => ({ ...prev, contract_number: e.target.value.toUpperCase() }))}
            />
          </div>
          <div className="field">
            <label className="label">Agreement Title *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Bulk Yarn Supply SLA"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Counterparty Entity *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. TransGlobal Logistics Ltd"
              value={form.counterparty}
              onChange={(e) => setForm((prev) => ({ ...prev, counterparty: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Classification</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
            >
              <option value="Vendor">Vendor / Supplier</option>
              <option value="Logistics">Logistics & Freight</option>
              <option value="Facility">Warehouse & Real Estate</option>
              <option value="Customer">Enterprise Wholesale Buyer</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Total Annualized Value (₹)</label>
            <input
              type="number"
              className="input"
              value={form.value}
              onChange={(e) => setForm((prev) => ({ ...prev, value: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="label">Expiration / Renewal Target</label>
            <input
              type="date"
              className="input"
              value={form.end_date}
              onChange={(e) => setForm((prev) => ({ ...prev, end_date: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Key Commitments & Obligations</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Minimum purchase guarantees, penalty clauses, or SLA delivery times..."
              value={form.obligations}
              onChange={(e) => setForm((prev) => ({ ...prev, obligations: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Commit Contract</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
