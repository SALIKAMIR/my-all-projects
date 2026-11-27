import React, { useState } from 'react';
import { Plus, CalendarDays } from 'lucide-react';
import { apiRequest } from '../services/api';

interface AttendanceViewProps {
  attendance: any[];
  employees: any[];
  onRefresh: () => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  attendance,
  employees,
  onRefresh,
}) => {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id || 'emp-01');

  const filteredRecords = attendance.filter((a) => a.date === selectedDate);
  const presentCount = filteredRecords.filter((a) => a.status === 'PRESENT').length;

  const handleManualCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({ employeeId: selectedEmpId }),
      });
      setShowManualModal(false);
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Check-in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Attendance & daily logs</h2>
          <p className="text-xs text-[var(--text-muted)]">Check-ins, total hours and workforce turnout.</p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="input-base"
          />
          <button onClick={() => setShowManualModal(true)} className="btn-base btn-primary">
            <Plus className="w-4 h-4" />
            Record attendance
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Logged present</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">{presentCount}</div>
          <span className="text-[11px] text-[var(--accent)] font-medium">Verified attendance punches</span>
        </div>

        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Total roster</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">{employees.length}</div>
          <span className="text-[11px] text-[var(--text-muted)]">Active employee headcount</span>
        </div>

        <div className="panel-elevated rounded-xl p-4">
          <span className="text-xs text-[var(--text-muted)] font-medium">Daily attendance ratio</span>
          <div className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">
            {Math.round((presentCount / (employees.length || 1)) * 100)}%
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">Workforce presence</span>
        </div>
      </div>

      <div className="panel-surface rounded-xl overflow-hidden">
        <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <CalendarDays className="w-3.5 h-3.5" />
            Attendance log for {selectedDate}
          </h3>
          <span className="text-xs text-[var(--text-muted)]">{filteredRecords.length} records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-clean">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Status</th>
                <th className="text-right">Total hours</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center">
                    <div className="text-[var(--text-muted)]">No attendance records logged for this date.</div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const emp = employees.find((e) => e.id === rec.employeeId);
                  return (
                    <tr key={rec.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-bold shrink-0">
                            {emp?.firstName?.charAt(0) || rec.employeeId.charAt(0)}
                          </div>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {emp ? `${emp.firstName} ${emp.lastName}` : rec.employeeId}
                          </span>
                        </div>
                      </td>
                      <td className="text-[var(--text-secondary)]">
                        {rec.checkIn ? new Date(rec.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </td>
                      <td className="text-[var(--text-secondary)]">
                        {rec.checkOut ? new Date(rec.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Active on shift'}
                      </td>
                      <td>
                        <span className={`badge ${rec.status === 'PRESENT' ? 'badge-success' : 'badge-neutral'}`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="text-right font-medium text-[var(--text-primary)]">
                        {rec.totalHours || 0} hrs
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showManualModal && (
        <div className="modal-overlay">
          <div className="modal-panel">
            <div className="modal-header">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Record staff check-in</h3>
              <button onClick={() => setShowManualModal(false)} className="btn-base btn-ghost btn-xs">
                &times;
              </button>
            </div>

            <form onSubmit={handleManualCheckIn} className="space-y-4">
              <div className="modal-body">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Select employee</label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="input-base"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.firstName} {e.lastName} ({e.employeeId})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowManualModal(false)} className="btn-base btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-base btn-primary">
                  {loading ? 'Submitting…' : 'Log check-in'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
