import { useState } from 'react';
import { useApi } from '../lib/useApi';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Panel, Modal, EmptyState, Badge } from '../components/ui';
import {
  Calendar as CalendarIcon,
  Plus,
  Clock,
  MapPin,
  Trash2,
  Tag,
} from 'lucide-react';
import type { BusinessEvent } from '../types';
import { date } from '../lib/format';

export default function BusinessCalendar() {
  const toast = useToast();
  const { data, refresh } = useApi(api.calendarEvents, []);
  const events = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'operations' as const,
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    location: 'Central Distribution Center',
    description: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.start_date) return;
    try {
      await api.createCalendarEvent(form);
      toast.show('Business event scheduled', 'emerald');
      setModalOpen(false);
      setForm({ title: '', category: 'operations', start_date: new Date().toISOString().slice(0, 10), end_date: '', location: 'Central Distribution Center', description: '' });
      refresh();
    } catch (err: any) {
      toast.show(err.message || 'Failed to schedule event', 'rose');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteCalendarEvent(id);
      toast.show('Event removed', 'emerald');
      refresh();
    } catch (err: any) {
      toast.show('Failed to remove event', 'rose');
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Business Calendar & Events</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Central enterprise schedule: statutory inventory audits, delivery milestones, and contract renewals.
          </p>
        </div>
        <div className="toolbar">
          <button className="btn sm primary" onClick={() => setModalOpen(true)}>
            <Plus size={14} />
            <span>Schedule Event</span>
          </button>
        </div>
      </div>

      {/* Events List */}
      <Panel title={`Upcoming Events & Deadlines (${events.length})`} flush>
        {events.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Event Date</th>
                  <th>Event Name & Details</th>
                  <th>Category</th>
                  <th>Location / Facility</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 12, color: 'var(--surface-secondary)' }}>
                      {date(ev.start_date)} {ev.end_date ? `→ ${date(ev.end_date)}` : ''}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--surface-secondary)', fontSize: 13 }}>{ev.title}</div>
                      {ev.description ? <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ev.description}</div> : null}
                    </td>
                    <td>
                      <span className={`badge ${ev.category === 'audit' ? 'danger' : ev.category === 'contract_renewal' ? 'warning' : 'active'}`}>
                        {ev.category.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={12} />
                        <span>{ev.location}</span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="btn sm icon danger" onClick={() => handleDelete(ev.id)} title="Delete event">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No scheduled events" sub="Coordinate cross-departmental operations." />
        )}
      </Panel>

      {/* New Event Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Business Event / Audit">
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field span-2">
            <label className="label">Event Title *</label>
            <input
              type="text"
              className="input"
              required
              placeholder="e.g. Annual Finished Fabric Physical Stock Count"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Category</label>
            <select
              className="select"
              value={form.category}
              onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value as any }))}
            >
              <option value="operations">General Operations</option>
              <option value="audit">Statutory / Internal Audit</option>
              <option value="contract_renewal">Contract Renewal</option>
              <option value="delivery">Major PO Delivery</option>
              <option value="corporate">Executive Board Meeting</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Facility / Location</label>
            <input
              type="text"
              className="input"
              value={form.location}
              onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">Start Date *</label>
            <input
              type="date"
              className="input"
              required
              value={form.start_date}
              onChange={(e) => setForm((prev) => ({ ...prev, start_date: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="label">End Date (Optional)</label>
            <input
              type="date"
              className="input"
              value={form.end_date}
              onChange={(e) => setForm((prev) => ({ ...prev, end_date: e.target.value }))}
            />
          </div>
          <div className="field span-2">
            <label className="label">Operational Directives & Notes</label>
            <textarea
              className="textarea"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }} className="span-2">
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn primary">Schedule Event</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
