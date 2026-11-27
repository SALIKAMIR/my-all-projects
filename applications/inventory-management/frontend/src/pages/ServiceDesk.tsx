import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  LifeBuoy,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  User,
  Filter,
} from 'lucide-react';
import type { ServiceTicket } from '../types';
import { dateTime } from '../lib/format';

export default function ServiceDesk() {
  const toast = useToast();
  const [filterStatus, setFilterStatus] = useState<string>('');

  const { data, refresh } = useApi(() => api.serviceTickets(filterStatus), [filterStatus]);
  const tickets = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<ServiceTicket | null>(null);
  const [resolutionText, setResolutionText] = useState('');

  const [form, setForm] = useState({
    title: '',
    category: 'Inventory',
    priority: 'normal' as const,
    requester: 'Internal Staff',
    assignee: 'Support Pool',
    description: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title) return;
    try {
      await api.createServiceTicket(form);
      toast.show('Service request ticket logged', 'emerald');
      setModalOpen(false);
      setForm({ title: '', category: 'Inventory', priority: 'normal', requester: 'Internal Staff', assignee: 'Support Pool', description: '' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to submit ticket', 'rose');
    }
  };

  const handleUpdateStatus = async (ticketId: number, status: string) => {
    try {
      await api.updateServiceTicket(ticketId, {
        status: status as any,
        resolution_notes: resolutionText || undefined,
      });
      toast.show(`Ticket status updated to ${status}`, 'cyan');
      setSelectedTicket(null);
      setResolutionText('');
      refresh();
    } catch (err: any) {
      toast.show('Failed to update ticket status', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Service Desk & Operations Support</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Internal service tickets, SLA tracking, terminal hardware issues, and vendor shipment escalations.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Raise Service Ticket</span>
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="card" style={{ padding: '12px 18px', display: 'flex', gap: 10, alignItems: 'center' }}>
        <Filter size={15} style={{ color: 'var(--text-muted)' }} />
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>Status Filter:</span>
        {(['', 'open', 'in_progress', 'resolved'] as const).map((st) => (
          <button
            key={st}
            className={`btn sm ${filterStatus === st ? 'primary' : 'ghost'}`}
            onClick={() => setFilterStatus(st)}
          >
            {st === '' ? 'All Requests' : st.replace('_', ' ').toUpperCase()}
          </button>
        ))}
      </div>

      {/* Ticket Table */}
      <Panel title={`Service Requests (${tickets.length})`} flush>
        {tickets.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Issue Summary</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Requester / Owner</th>
                  <th>Status</th>
                  <th>Logged Date</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 12, color: 'var(--accent-amber)' }}>
                      {t.ticket_number}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--surface-secondary)', fontSize: 13 }}>{t.title}</div>
                      {t.description ? <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.description}</div> : null}
                    </td>
                    <td><span className="badge">{t.category}</span></td>
                    <td>
                      <span className={`badge ${t.priority === 'critical' || t.priority === 'high' ? 'danger' : 'active'}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div>{t.requester}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Assignee: {t.assignee}</div>
                    </td>
                    <td>
                      <span className={`badge ${t.status === 'resolved' || t.status === 'closed' ? 'active' : t.status === 'in_progress' ? 'warning' : 'danger'}`}>
                        {t.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{dateTime(t.created_at)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn sm ghost" onClick={() => setSelectedTicket(t)}>
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No active service tickets" sub="Service desk queue is currently operational." />
        )}
      </Panel>

      {/* Manage Ticket Modal */}
      <Modal open={selectedTicket !== null} onClose={() => setSelectedTicket(null)} title={`Manage Ticket ${selectedTicket?.ticket_number || ''}`}>
        {selectedTicket ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--surface-secondary)' }}>{selectedTicket.title}</h4>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{selectedTicket.description}</p>
            </div>
            <div className="field">
              <label className="label">Resolution / Action Notes</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder="Document resolution steps, parts replaced, or corrective measures..."
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {selectedTicket.status !== 'in_progress' && selectedTicket.status !== 'resolved' ? (
                <button className="btn warning sm" onClick={() => handleUpdateStatus(selectedTicket.id, 'in_progress')}>
                  Start Progress
                </button>
              ) : null}
              {selectedTicket.status !== 'resolved' ? (
                <button className="btn primary sm" onClick={() => handleUpdateStatus(selectedTicket.id, 'resolved')}>
                  Resolve Ticket
                </button>
              ) : null}
              <button className="btn sm" onClick={() => setSelectedTicket(null)}>Close</button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* New Ticket Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log New Service / Incident Ticket">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field span-2">
            <label className="label">Subject / Issue Summary *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Dock 4 Weighing Scale Zero-Cal Error"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Category</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
            >
              <option value="Inventory">Inventory Variance</option>
              <option value="Logistics">Logistics & Freight</option>
              <option value="Hardware">Scanner / Terminal Hardware</option>
              <option value="Billing">Invoicing & GST</option>
              <option value="General">General Support</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Priority Level</label>
            <select
              className="select"
              value={form.priority}
              onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value as any }))}
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="critical">Critical (Blocker)</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Requester</label>
            <input
              type="text"
              className="input"
              value={form.requester}
              onChange={(e) => setForm((prev) => ({ ...prev, requester: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Assigned Group</label>
            <input
              type="text"
              className="input"
              value={form.assignee}
              onChange={(e) => setForm((prev) => ({ ...prev, assignee: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Detailed Observation</label>
            <textarea
              className="textarea"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Log Ticket</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
