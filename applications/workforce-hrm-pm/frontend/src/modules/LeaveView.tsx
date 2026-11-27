import React, { useState } from 'react';
import { Plus, Check, X, CalendarDays } from 'lucide-react';
import { apiRequest } from '../services/api';

interface LeaveViewProps {
  leaves: any[];
  employees: any[];
  onRefresh: () => void;
}

export const LeaveView: React.FC<LeaveViewProps> = ({
  leaves,
  employees,
  onRefresh,
}) => {
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id || 'emp-01');
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0]);
  const [totalDays, setTotalDays] = useState('2');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/leaves', {
        method: 'POST',
        body: JSON.stringify({
          employeeId,
          leaveType,
          startDate,
          endDate,
          totalDays: Number(totalDays),
          reason,
        }),
      });
      setShowApplyModal(false);
      setReason('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to submit leave request');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await apiRequest(`/leaves/${id}/approve`, { method: 'PATCH' });
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Approval failed');
    }
  };

  const handleReject = async (id: string) => {
    if (!window.confirm('Reject this leave request?')) return;
    try {
      await apiRequest(`/leaves/${id}/reject`, { method: 'PATCH' });
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Rejection failed');
    }
  };

  const pendingCount = leaves.filter((l) => l.status === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Leave management</h2>
          <p className="text-xs text-[var(--text-muted)]">{leaves.length} requests · {pendingCount} pending approval</p>
        </div>

        <button onClick={() => setShowApplyModal(true)} className="btn-base btn-primary">
          <Plus className="w-4 h-4" />
          Apply for leave
        </button>
      </div>

      {leaves.length === 0 ? (
        <div className="panel-elevated rounded-xl p-8 text-center">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
            <CalendarDays className="w-5 h-5 text-[var(--text-muted)]" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">No leave requests yet</h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">Submitted applications and pending approvals will appear here.</p>
          <button onClick={() => setShowApplyModal(true)} className="btn-base btn-primary mt-4">
            <Plus className="w-4 h-4" />
            Submit leave request
          </button>
        </div>
      ) : (
        <div className="panel-surface rounded-xl overflow-hidden">
          <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">Leave applications</h3>
            <span className="text-xs text-[var(--text-muted)]">{leaves.length} total</span>
          </div>

          <div className="overflow-x-auto">
            <table className="table-clean">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Leave type</th>
                  <th>Duration</th>
                  <th>Days</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => {
                  const emp = employees.find((e) => e.id === leave.employeeId);
                  return (
                    <tr key={leave.id}>
                      <td>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {emp ? `${emp.firstName} ${emp.lastName}` : leave.employeeId}
                        </span>
                      </td>
                      <td className="text-[var(--text-secondary)] font-medium">{leave.leaveType}</td>
                      <td className="text-[var(--text-secondary)]">
                        {leave.startDate} → {leave.endDate}
                      </td>
                      <td className="font-semibold text-[var(--text-primary)]">{leave.totalDays}d</td>
                      <td className="text-[var(--text-muted)] max-w-[160px] truncate">{leave.reason}</td>
                      <td>
                        <span
                          className={`badge ${leave.status === 'APPROVED' ? 'badge-success' : leave.status === 'REJECTED' ? 'badge-danger' : 'badge-warning'}`}
                        >
                          {leave.status}
                        </span>
                      </td>
                      <td className="text-right">
                        {leave.status === 'PENDING' ? (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleApprove(leave.id)}
                              title="Approve leave"
                              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--accent)] hover:bg-[var(--accent-soft)] transition"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleReject(leave.id)}
                              title="Reject leave"
                              className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-red-400 hover:bg-red-500/10 transition"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">Finalized</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showApplyModal && (
        <div className="modal-overlay">
          <div className="modal-panel">
            <div className="modal-header">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Submit leave request</h3>
              <button onClick={() => setShowApplyModal(false)} className="btn-base btn-ghost btn-xs">
                &times;
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4">
              <div className="modal-body">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Employee</label>
                  <select
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="input-base"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Leave category</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="input-base"
                  >
                    <option value="Annual Leave">Annual Leave</option>
                    <option value="Casual Leave">Casual Leave</option>
                    <option value="Sick Leave">Sick Leave</option>
                    <option value="Unpaid Leave">Unpaid Leave</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Start date</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="input-base"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">End date</label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="input-base"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Total days</label>
                  <input
                    type="number"
                    required
                    value={totalDays}
                    onChange={(e) => setTotalDays(e.target.value)}
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Reason</label>
                  <textarea
                    rows={2}
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Provide context for manager review…"
                    className="input-base"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowApplyModal(false)} className="btn-base btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-base btn-primary">
                  {loading ? 'Submitting…' : 'Submit leave application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
