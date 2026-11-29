import { useState } from 'react';
import { Users } from 'lucide-react';
import { api } from '../api';
import { useApi } from '../lib/useApi';
import { useToast } from '../components/Toast';
import { useAuth } from '../providers/AuthProvider';
import { isAdminUser } from '../lib/access';
import type { UserAccount } from '../types';
import AuditPanel from './ecosystem/AuditPanel';
import EventsPanel from './ecosystem/EventsPanel';
import UserAccessPanel from './ecosystem/UserAccessPanel';
import UserFormModal from './ecosystem/UserFormModal';

type HubTab = 'audit' | 'events' | 'users';

export default function EcosystemHub() {
  const toast = useToast();
  const { user: currentUser } = useAuth();
  const admin = isAdminUser(currentUser);
  const [activeTab, setActiveTab] = useState<HubTab>('audit');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const { data: auditData, refresh: refreshAudit } = useApi(() => api.auditLogs(100), []);
  const { data: eventsData } = useApi(api.integrationEvents, []);
  const { data: usersData, refresh: refreshUsers } = useApi(
    () => (admin ? api.users() : Promise.resolve({ items: [] as UserAccount[] })),
    [admin],
  );

  const auditLogs = auditData?.items || [];
  const events = eventsData?.items || [];
  const users = admin ? usersData?.items || [] : [];

  const openCreate = () => {
    setEditingUser(null);
    setUserModalOpen(true);
  };

  const openEdit = (user: UserAccount) => {
    setEditingUser(user);
    setUserModalOpen(true);
  };

  const handleSaved = () => {
    setUserModalOpen(false);
    setEditingUser(null);
    refreshUsers();
  };

  const handleToggleStatus = async (user: UserAccount) => {
    if (user.is_active && !window.confirm(`Deactivate ${user.full_name} and sign out all their sessions?`)) return;
    setBusyUserId(user.id);
    try {
      const result = await api.setUserStatus(user.id, !user.is_active);
      toast.show(result.message || 'Account status updated.', 'emerald');
      refreshUsers();
    } catch (err: any) {
      toast.show(err.message || 'Failed to update account status', 'rose');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevokeSessions = async (user: UserAccount) => {
    if (!window.confirm(`Sign out every active session for ${user.full_name}?`)) return;
    setBusyUserId(user.id);
    try {
      const result = await api.revokeUserSessions(user.id);
      toast.show(result.message || 'Sessions revoked.', 'emerald');
    } catch (err: any) {
      toast.show(err.message || 'Failed to revoke sessions', 'rose');
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--surface-secondary)' }}>Universal Audit & Governance Hub</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
            Immutable chronological audit trails, transactional integration events, and operator access control.
          </p>
        </div>

        {admin && activeTab === 'users' ? (
          <div className="toolbar">
            <button className="btn sm primary" onClick={openCreate}>
              <Users size={14} />
              <span>New Operator Account</span>
            </button>
          </div>
        ) : null}
      </div>

      <div className="tabs">
        <button className={`tab ${activeTab === 'audit' ? 'active' : ''}`} onClick={() => setActiveTab('audit')}>
          Universal Audit Trail ({auditLogs.length})
        </button>
        <button className={`tab ${activeTab === 'events' ? 'active' : ''}`} onClick={() => setActiveTab('events')}>
          Integration Events Outbox ({events.length})
        </button>
        {admin ? (
          <button className={`tab ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
            User Accounts & Access ({users.length})
          </button>
        ) : null}
      </div>

      {activeTab === 'audit' ? <AuditPanel logs={auditLogs} onRefresh={refreshAudit} /> : null}
      {activeTab === 'events' ? <EventsPanel events={events} /> : null}
      {admin && activeTab === 'users' ? (
        <UserAccessPanel
          users={users}
          currentUserId={currentUser?.id}
          busyUserId={busyUserId}
          onAdd={openCreate}
          onEdit={openEdit}
          onToggleStatus={(user) => void handleToggleStatus(user)}
          onRevokeSessions={(user) => void handleRevokeSessions(user)}
        />
      ) : null}

      <UserFormModal
        open={userModalOpen}
        editingUser={editingUser}
        onClose={() => {
          setUserModalOpen(false);
          setEditingUser(null);
        }}
        onSaved={handleSaved}
      />
    </div>
  );
}
