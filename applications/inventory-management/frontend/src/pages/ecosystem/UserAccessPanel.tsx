import { KeyRound, Pencil, Plus, Power } from 'lucide-react';
import { Panel } from '../../components/ui';
import { isAdminUser } from '../../lib/access';
import type { UserAccount } from '../../types';

export default function UserAccessPanel({
  users,
  currentUserId,
  busyUserId,
  onAdd,
  onEdit,
  onToggleStatus,
  onRevokeSessions,
}: {
  users: UserAccount[];
  currentUserId?: number;
  busyUserId: number | null;
  onAdd: () => void;
  onEdit: (user: UserAccount) => void;
  onToggleStatus: (user: UserAccount) => void;
  onRevokeSessions: (user: UserAccount) => void;
}) {
  return (
    <Panel
      title="System Operators & Access"
      actions={
        <button className="btn sm primary" onClick={onAdd}>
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
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  <div className="cell-main">
                    <div className="avatar-emoji">👤</div>
                    <div>
                      <div style={{ fontWeight: 600 }}>{user.full_name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{user.email}</div>
                    </div>
                  </div>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)' }}>{user.username}</td>
                <td>
                  <span className={`badge ${isAdminUser(user) ? 'active' : ''}`}>{user.role}</span>
                </td>
                <td>
                  <span className={`badge ${user.app_inventory_access ? 'active' : 'warning'}`}>
                    {user.app_inventory_access ? 'ENABLED' : 'NO ACCESS'}
                  </span>
                </td>
                <td>
                  <span className={`badge ${user.is_active ? 'active' : 'warning'}`}>
                    {user.is_active ? 'ENABLED' : 'DISABLED'}
                  </span>
                </td>
                <td>
                  <div className="toolbar" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title={`Edit ${user.full_name}`}
                      aria-label={`Edit ${user.full_name}`}
                      onClick={() => onEdit(user)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={user.is_active ? 'Deactivate account' : 'Reactivate account'}
                      aria-label={user.is_active ? `Deactivate ${user.full_name}` : `Reactivate ${user.full_name}`}
                      disabled={busyUserId === user.id || Boolean(user.is_active && user.id === currentUserId)}
                      onClick={() => onToggleStatus(user)}
                    >
                      <Power size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Revoke all sessions"
                      aria-label={`Revoke sessions for ${user.full_name}`}
                      disabled={busyUserId === user.id}
                      onClick={() => onRevokeSessions(user)}
                    >
                      <KeyRound size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
