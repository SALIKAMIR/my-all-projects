import React from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '../services/api';

interface NotificationsViewProps {
  notifications: any[];
  onRefresh: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onRefresh,
}) => {
  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/notifications/mark-all-read', { method: 'PATCH' });
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Action failed');
    }
  };

  const pendingCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Notifications</h2>
          <p className="text-xs text-[var(--text-muted)]">{notifications.length} alerts · {pendingCount} unread</p>
        </div>

        {pendingCount > 0 && (
          <button onClick={handleMarkAllRead} className="btn-base btn-secondary">
            <CheckCheck className="w-3.5 h-3.5" />
            Mark all read
          </button>
        )}
      </div>

      <div className="panel-surface rounded-xl divide-y divide-[var(--border-subtle)]">
        {notifications.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
              <Bell className="w-5 h-5 text-[var(--text-muted)]" />
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">No notifications yet</h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">Notifications about tasks, leaves and approvals will appear here.</p>
          </div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-4 flex items-start gap-3 transition ${notif.read ? 'bg-[var(--bg-surface-1)]/40' : 'bg-[var(--accent-soft)]/30'}`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  notif.category === 'LEAVE'
                    ? 'bg-amber-500/12 text-[var(--status-warning)]'
                    : notif.category === 'TASK'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                }`}
              >
                <Bell className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">{notif.title}</h4>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{notif.message}</p>
                <span className="text-[10px] text-[var(--text-muted)] mt-1 block">
                  {new Date(notif.createdAt).toLocaleString()}
                </span>
              </div>

              {!notif.read && (
                <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0 mt-1.5 flex-shrink-0" />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
