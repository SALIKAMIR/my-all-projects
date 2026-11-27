import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, CalendarOff, Clock, CheckSquare, Check, X, RefreshCw, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../services/api';

interface ApprovalItem {
  id: string;
  kind: 'LEAVE' | 'TIMESHEET' | 'TASK_REVIEW';
  title: string;
  detail: string;
  requestedAt: string;
  amount: number;
}

interface ApprovalsResponse {
  items: ApprovalItem[];
  counts: { leaves: number; timesheets: number; reviews: number; total: number };
}

interface ApprovalsViewProps {
  onRefresh: () => void;
}

const kindMeta: Record<ApprovalItem['kind'], { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  LEAVE: { label: 'Leave request', icon: CalendarOff },
  TIMESHEET: { label: 'Timesheet', icon: Clock },
  TASK_REVIEW: { label: 'Task review', icon: CheckSquare },
};

export const ApprovalsView: React.FC<ApprovalsViewProps> = ({ onRefresh }) => {
  const [data, setData] = useState<ApprovalsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ApprovalsResponse>('/approvals');
      setData(res.data ?? { items: [], counts: { leaves: 0, timesheets: 0, reviews: 0, total: 0 } });
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Approvals could not be loaded');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (item: ApprovalItem, decision: 'approve' | 'reject') => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      if (item.kind === 'LEAVE') {
        await apiRequest(`/leaves/${item.id}/${decision === 'approve' ? 'approve' : 'reject'}`, {
          method: 'PATCH',
          body: JSON.stringify({ reason: decision === 'reject' ? 'Declined from approvals queue' : undefined }),
        });
      } else if (item.kind === 'TIMESHEET') {
        await apiRequest(`/timesheets/${item.id}/approve`, {
          method: 'PATCH',
          body: JSON.stringify({ isApproved: decision === 'approve' }),
        });
      } else {
        await apiRequest(`/tasks/${item.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: decision === 'approve' ? 'DONE' : 'IN_PROGRESS' }),
        });
      }

      setFeedback(`${kindMeta[item.kind].label} ${decision === 'approve' ? 'approved' : 'sent back'}.`);
      await load();
      onRefresh();
    } catch (err: any) {
      setFeedback(err?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Approvals inbox</h2>
          <p className="text-xs text-[var(--text-muted)]">
            One queue for leave requests, timesheets and tasks awaiting review.
          </p>
        </div>
        <button onClick={load} className="btn-base btn-secondary btn-sm" disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total pending', value: data?.counts.total ?? 0 },
          { label: 'Leave', value: data?.counts.leaves ?? 0 },
          { label: 'Timesheets', value: data?.counts.timesheets ?? 0 },
          { label: 'Task reviews', value: data?.counts.reviews ?? 0 },
        ].map((stat) => (
          <div key={stat.label} className="panel-surface rounded-xl p-4">
            <span className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">{stat.label}</span>
            <span className="block text-2xl font-semibold text-[var(--text-primary)] mt-1">{stat.value}</span>
          </div>
        ))}
      </div>

      {feedback && (
        <div className="panel-surface rounded-lg px-4 py-2.5 text-xs text-[var(--text-secondary)]">{feedback}</div>
      )}

      <div className="panel-surface rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <AlertTriangle className="w-5 h-5 text-[var(--status-warning)] mx-auto mb-2" />
            <p className="text-xs text-[var(--status-danger)]">{error}</p>
            <button onClick={load} className="btn-base btn-secondary btn-sm mt-3">
              Try again
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardCheck className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Nothing waiting on you</h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Leave requests, timesheets and task reviews will appear here as your team submits them.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {data.items.map((item) => {
              const meta = kindMeta[item.kind];
              const Icon = meta.icon;
              return (
                <li key={`${item.kind}-${item.id}`} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3">
                  <span className="w-8 h-8 rounded-lg bg-[var(--bg-surface-3)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[var(--text-primary)] truncate">{item.title}</span>
                    <span className="block text-[11px] text-[var(--text-muted)] truncate">{item.detail}</span>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">{item.requestedAt}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => act(item, 'approve')}
                      disabled={busyId === item.id}
                      className="btn-base btn-primary btn-xs"
                    >
                      <Check className="w-3 h-3" />
                      Approve
                    </button>
                    <button
                      onClick={() => act(item, 'reject')}
                      disabled={busyId === item.id}
                      className="btn-base btn-ghost btn-xs"
                    >
                      <X className="w-3 h-3" />
                      {item.kind === 'TASK_REVIEW' ? 'Reopen' : 'Decline'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
