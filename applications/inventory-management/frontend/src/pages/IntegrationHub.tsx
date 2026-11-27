import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  Network,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRightLeft,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import type { IntegrationConnector } from '../types';
import { dateTime } from '../lib/format';

export default function IntegrationHub() {
  const toast = useToast();
  const { data, refresh } = useApi(api.connectors, []);
  const connectors = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    name: '',
    service_type: 'custom_webhook',
    direction: 'bi-directional' as const,
    endpoint_url: 'http://127.0.0.1:8080/webhook',
    auth_type: 'api_key',
    sync_interval_min: 30,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name) return;
    try {
      await api.createConnector(form);
      toast.show('Integration connector configured', 'emerald');
      setModalOpen(false);
      setForm({ name: '', service_type: 'custom_webhook', direction: 'bi-directional', endpoint_url: 'http://127.0.0.1:8080/webhook', auth_type: 'api_key', sync_interval_min: 30 });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create connector', 'rose');
    }
  };

  const handleTestSync = async (id: number) => {
    setTestingId(id);
    try {
      const res = await api.testConnectorSync(id);
      if (res.ok) {
        toast.show(res.message, 'emerald');
      } else {
        toast.show(res.message, 'rose');
      }
      refresh();
    } catch (err: any) {
      toast.show('Handshake verification failed', 'rose');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteConnector(id);
      toast.show('Connector unregistered', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show('Failed to remove connector', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Integration & Data Exchange Hub</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Deterministic enterprise connectors: ERP data synchronization, automated webhooks, and logistics tracking pipes.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Register Pipeline</span>
          </button>
        </div>
      </div>

      {/* Connectors Table */}
      <Panel title={`Configured Data Exchange Pipelines (${connectors.length})`} flush>
        {connectors.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pipeline Name</th>
                  <th>Service Type</th>
                  <th>Direction</th>
                  <th>Endpoint Target</th>
                  <th>Sync Frequency</th>
                  <th>Last Handshake</th>
                  <th>Health Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {connectors.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600, color: 'var(--surface-secondary)' }}>{c.name}</td>
                    <td><span className="badge">{c.service_type}</span></td>
                    <td>
                      <span className="badge active">{c.direction}</span>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
                      {c.endpoint_url || 'Unassigned'}
                    </td>
                    <td style={{ fontSize: 12 }}>Every {c.sync_interval_min}m</td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {c.last_sync_at ? dateTime(c.last_sync_at) : 'Never synced'}
                    </td>
                    <td>
                      <span className={`badge ${c.status === 'connected' ? 'active' : c.status === 'error' ? 'danger' : 'warning'}`}>
                        {c.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          className="btn sm"
                          onClick={() => handleTestSync(c.id)}
                          disabled={testingId === c.id}
                        >
                          <RefreshCw size={12} className={testingId === c.id ? 'spin' : ''} />
                          <span>{testingId === c.id ? 'Verifying...' : 'Test Sync'}</span>
                        </button>
                        <button className="btn sm icon danger" onClick={() => handleDelete(c.id)} title="Unlink connector">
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
          <EmptyState title="No active data pipelines" sub="Connect ERPs, carrier tracking systems, or external accounting ledgers." />
        )}
      </Panel>

      {/* New Connector Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Configure Enterprise Data Pipeline">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field">
            <label className="label">Pipeline Name *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. ERP General Ledger Sync"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Protocol / Target</label>
            <select
              className="select"
              value={form.service_type}
              onChange={(e) => setForm((prev) => ({ ...prev, service_type: e.target.value }))}
            >
              <option value="custom_webhook">Custom HTTP Webhook</option>
              <option value="sap_erp">SAP ERP Connector</option>
              <option value="tally_prime">Tally Prime XML Gateway</option>
              <option value="shopify_order_sync">E-Commerce Inward Orders</option>
              <option value="logistics_tracking">Freight Carrier Telematics</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Traffic Direction</label>
            <select
              className="select"
              value={form.direction}
              onChange={(e) => setForm((prev) => ({ ...prev, direction: e.target.value as any }))}
            >
              <option value="bi-directional">Bi-directional Synchronization</option>
              <option value="outbound">Outbound Push Only</option>
              <option value="inbound">Inbound Ingest Only</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Interval Cadence (Minutes)</label>
            <input
              type="number"
              min={5}
              max={1440}
              className="input"
              value={form.sync_interval_min}
              onChange={(e) => setForm((prev) => ({ ...prev, sync_interval_min: Number(e.target.value) }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Remote API Endpoint URL *</label>
            <input
              type="url"
              className="input"
              required
              placeholder="https://api.partner.com/v1/sync"
              value={form.endpoint_url}
              onChange={(e) => setForm((prev) => ({ ...prev, endpoint_url: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Activate Connector</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
