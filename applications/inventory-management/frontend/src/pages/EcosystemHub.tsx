import { useState, type FormEvent } from 'react';
import {
  Plus,
  Bell,
  CheckCircle2,
  Clock,
  Filter,
  History,
  Key,
  Lock,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { dateTime } from '../lib/format';
import { Panel, Modal, EmptyState } from '../components/ui';

export default function EcosystemHub() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'audit' | 'events' | 'users'>('audit');

  // Audit timeline state
  const { data: auditData, loading: auditLoading, refresh: refreshAudit } = useApi(() => api.auditLogs(100), []);

  // Events outbox state
  const { data: eventsData, refresh: refreshEvents } = useApi(api.integrationEvents, []);

  // Users state
  const { data: usersData, refresh: refreshUsers } = useApi(api.users, []);

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    full_name: '',
    email: '',
    password: 'password123',
    role: 'Operations Specialist',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const auditLogs = auditData?.items || [];
  const events = eventsData?.items || [];
  const users = usersData?.items || [];

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!userForm.username.trim() || !userForm.full_name.trim()) {
      toast.show('Username and name are required', 'warning');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.createUser({
        ...userForm,
        app_inventory_access: 1,
        app_hrm_access: 0,
        app_crm_access: 0,
      });
      toast.show('User account created.', 'emerald');
      setUserModalOpen(false);
      setUserForm({ username: '', full_name: '', email: '', password: 'password123', role: 'Operations Specialist' });
      refreshUsers();
    } catch (err: any) {
      toast.show(err.message || 'Failed to create user', 'rose');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Universal Audit & Governance Hub</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Immutable chronological audit trails, transactional integration events, and operator access control.
          </p>
        </div>

        <div className="toolbar">
          {activeTab === 'users' ? (
            <button className="btn sm primary" onClick={() => setUserModalOpen(true)}>
              <Users size={14} />
              <span>New Operator Account</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          Universal Audit Trail ({auditLogs.length})
        </button>
        <button
          className={`tab ${activeTab === 'events' ? 'active' : ''}`}
          onClick={() => setActiveTab('events')}
        >
          Integration Events Outbox ({events.length})
        </button>
        <button
          className={`tab ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          User Accounts & Access ({users.length})
        </button>
      </div>

      {/* Universal Audit Trail */}
      {activeTab === 'audit' ? (
        <Panel
          title="Central Business Operation Audit Log"
          sub="Traceable history of creation, modification, stock movements, and reconciliations."
          actions={
            <button className="btn sm ghost" onClick={refreshAudit}>
              <RefreshCw size={13} />
              <span>Refresh Log</span>
            </button>
          }
          flush
        >
          {auditLogs.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Target Entity</th>
                    <th>Entity Ref</th>
                    <th>Operator</th>
                    <th>Summary Details</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {dateTime(log.created_at)}
                      </td>
                      <td>
                        <span className="badge active" style={{ textTransform: 'uppercase' }}>
                          {log.event_type}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{log.entity_type}</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{log.entity_id || '—'}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{log.actor || 'operator'}</td>
                      <td style={{ color: 'var(--text-main)', maxWidth: 400 }}>{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<History size={32} />}
              title="No Audit Records"
              sub="Business operations will automatically appear in this immutable timeline."
            />
          )}
        </Panel>
      ) : null}

      {/* Integration Outbox */}
      {activeTab === 'events' ? (
        <Panel title="Event Synchronization Outbox" flush>
          {events.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Event ID</th>
                    <th>Event Type</th>
                    <th>Source Module</th>
                    <th>Target Module</th>
                    <th>Status</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>#{ev.id}</td>
                      <td style={{ fontWeight: 600 }}>{ev.event_type}</td>
                      <td>{ev.source_app}</td>
                      <td>{ev.target_app}</td>
                      <td>
                        <span className={`badge ${ev.status === 'completed' ? 'active' : 'warning'}`}>
                          {ev.status?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{dateTime(ev.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No Integration Events" sub="The outbox is currently clear." />
          )}
        </Panel>
      ) : null}

      {/* Users and Access Control */}
      {activeTab === 'users' ? (
        <Panel
          title="System Operators & Access"
          actions={
            <button className="btn sm primary" onClick={() => setUserModalOpen(true)}>
              <Plus size={14} />
              <span>Add Operator</span>
            </button>
          }
          flush
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Operator Name</th>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Inventory Access</th>
                  <th>Account Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="cell-main">
                        <div className="avatar-emoji">👤</div>
                        <div style={{ fontWeight: 600 }}>{u.full_name}</div>
                      </div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{u.username}</td>
                    <td>
                      <span className="badge">{u.role}</span>
                    </td>
                    <td>
                      <span className="badge active">FULL ACCESS</span>
                    </td>
                    <td>
                      <span className="badge active">ENABLED</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      {/* Operator Creation Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title="Add System Operator"
        sub="Create authenticated login credentials for staff members."
        size="sm"
        footer={
          <>
            <button className="btn" onClick={() => setUserModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </button>
            <button className="btn primary" onClick={handleCreateUser} disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create Account'}
            </button>
          </>
        }
      >
        <form onSubmit={handleCreateUser} className="form-grid">
          <div className="field span-2">
            <label className="label">Full Name *</label>
            <input
              type="text"
              required
              className="input"
              value={userForm.full_name}
              onChange={(e) => setUserForm((p) => ({ ...p, full_name: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Username *</label>
            <input
              type="text"
              required
              className="input"
              value={userForm.username}
              onChange={(e) => setUserForm((p) => ({ ...p, username: e.target.value }))}
            />
          </div>

          <div className="field">
            <label className="label">Role</label>
            <input
              type="text"
              className="input"
              value={userForm.role}
              onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value }))}
            />
          </div>

          <div className="field span-2">
            <label className="label">Password</label>
            <input
              type="password"
              required
              className="input"
              value={userForm.password}
              onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
