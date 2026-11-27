import React, { useCallback, useEffect, useState } from 'react';
import { X, Mail, Building2, Briefcase, CalendarDays, Pencil, Trash2, AlertTriangle, CheckSquare, Clock } from 'lucide-react';
import { apiRequest } from '../services/api';

interface EmployeeProfileDrawerProps {
  employeeId: string | null;
  departments: any[];
  onClose: () => void;
  onRefresh: () => void;
}

type TabId = 'overview' | 'attendance' | 'leave' | 'work';

const tabs: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Profile' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'leave', label: 'Leave' },
  { id: 'work', label: 'Work' },
];

export const EmployeeProfileDrawer: React.FC<EmployeeProfileDrawerProps> = ({
  employeeId,
  departments,
  onClose,
  onRefresh,
}) => {
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<any>({});

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/employees/${employeeId}`);
      setEmployee(res.data);
      setError(null);
      setForm({
        firstName: res.data?.firstName ?? '',
        lastName: res.data?.lastName ?? '',
        email: res.data?.email ?? '',
        designation: res.data?.designation ?? '',
        departmentId: res.data?.departmentId ?? '',
        employmentStatus: res.data?.employmentStatus ?? 'ACTIVE',
        monthlySalary: res.data?.monthlySalary ?? 0,
      });
    } catch (err: any) {
      setError(err?.message || 'Employee could not be loaded');
      setEmployee(null);
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId) return;
    setTab('overview');
    setEditing(false);
    setFormError(null);
    load();
  }, [employeeId, load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (employeeId) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [employeeId, onClose]);

  if (!employeeId) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await apiRequest(`/employees/${employeeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...form, monthlySalary: Number(form.monthlySalary) }),
      });
      await load();
      onRefresh();
      setEditing(false);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Remove ${employee?.firstName} ${employee?.lastName} from the directory? This cannot be undone.`)) {
      return;
    }
    try {
      await apiRequest(`/employees/${employeeId}`, { method: 'DELETE' });
      onRefresh();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not remove employee');
    }
  };

  const departmentName =
    departments.find((d) => d.id === employee?.departmentId)?.name || employee?.departmentName || 'Unassigned';

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <aside className="relative h-full w-full max-w-xl bg-[var(--bg-surface-1)] border-l border-[var(--border-default)] shadow-2xl flex flex-col">
        <header className="flex items-start gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-sm font-bold shrink-0">
            {employee?.firstName ? employee.firstName.charAt(0).toUpperCase() : '?'}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
              {employee ? `${employee.firstName} ${employee.lastName}` : 'Employee profile'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {employee?.designation || '—'} · {employee?.employeeId || ''}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.04]" aria-label="Close profile">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex items-center gap-1 px-4 py-2 border-b border-[var(--border-subtle)] overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition whitespace-nowrap ${
                tab === t.id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
              }`}
            >
              {t.label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={() => setEditing((p) => !p)} className="btn-base btn-ghost btn-xs">
              <Pencil className="w-3 h-3" />
              {editing ? 'Cancel' : 'Edit'}
            </button>
            <button onClick={handleDelete} className="btn-base btn-ghost btn-xs text-[var(--status-danger)]">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && <div className="text-xs text-[var(--text-muted)]">Loading employee record…</div>}

          {!loading && error && (
            <div className="panel-surface rounded-lg p-3 text-xs text-[var(--status-danger)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {!loading && employee && tab === 'overview' && (
            editing ? (
              <form onSubmit={handleSave} className="space-y-3">
                {formError && <div className="text-xs text-[var(--status-danger)]">{formError}</div>}
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">First name</span>
                    <input className="input-base w-full" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">Last name</span>
                    <input className="input-base w-full" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
                  </label>
                </div>
                <label className="block">
                  <span className="block text-[11px] text-[var(--text-muted)] mb-1">Email</span>
                  <input type="email" className="input-base w-full" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">Designation</span>
                    <input className="input-base w-full" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">Department</span>
                    <select className="input-base w-full" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">Employment status</span>
                    <select className="input-base w-full" value={form.employmentStatus} onChange={(e) => setForm({ ...form, employmentStatus: e.target.value })}>
                      <option value="ACTIVE">Active</option>
                      <option value="ON_LEAVE">On leave</option>
                      <option value="PROBATION">Probation</option>
                      <option value="TERMINATED">Terminated</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-muted)] mb-1">Monthly gross (INR)</span>
                    <input type="number" className="input-base w-full" value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })} />
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditing(false)} className="btn-base btn-secondary btn-sm">Cancel</button>
                  <button type="submit" disabled={saving} className="btn-base btn-primary btn-sm">{saving ? 'Saving…' : 'Save changes'}</button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InfoTile icon={Mail} label="Email" value={employee.email} />
                  <InfoTile icon={Briefcase} label="Designation" value={employee.designation} />
                  <InfoTile icon={Building2} label="Department" value={departmentName} />
                  <InfoTile icon={CalendarDays} label="Joining date" value={employee.joiningDate} />
                </div>
                <div className="panel-surface rounded-lg p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">Employee ID</span>
                    <span className="text-[var(--text-primary)] font-medium">{employee.employeeId}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">Employment type</span>
                    <span className="text-[var(--text-primary)] font-medium">{employee.employmentType?.replace('_', ' ')}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">Status</span>
                    <span className={`badge ${employee.employmentStatus === 'ACTIVE' ? 'badge-success' : 'badge-neutral'}`}>{employee.employmentStatus}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)]">Monthly gross</span>
                    <span className="text-[var(--text-primary)] font-medium">₹{(employee.monthlySalary || 0).toLocaleString('en-IN')}</span>
                  </div>
                </div>
                {Array.isArray(employee.skills) && employee.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {employee.skills.map((s: string) => (
                      <span key={s} className="badge badge-neutral">{s}</span>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {!loading && employee && tab === 'attendance' && (
            <SimpleList
              empty="No attendance recorded yet."
              items={(employee.attendance || []).slice().reverse().map((a: any) => ({
                id: a.id,
                primary: a.date,
                secondary: `${a.status}${a.checkIn ? ` · in ${a.checkIn}` : ''}${a.checkOut ? ` · out ${a.checkOut}` : ''}`,
              }))}
              icon={CalendarDays}
            />
          )}

          {!loading && employee && tab === 'leave' && (
            <SimpleList
              empty="No leave requests for this employee."
              items={(employee.leaves || []).map((l: any) => ({
                id: l.id,
                primary: `${l.leaveType} · ${l.totalDays} day(s)`,
                secondary: `${l.startDate} → ${l.endDate} · ${l.status}`,
              }))}
              icon={CalendarDays}
            />
          )}

          {!loading && employee && tab === 'work' && (
            <div className="space-y-4">
              <SimpleList
                empty="No open tasks assigned."
                items={(employee.tasks || []).map((t: any) => ({
                  id: t.id,
                  primary: t.title,
                  secondary: `${t.status} · ${t.priority}${t.dueDate ? ` · due ${t.dueDate}` : ''}`,
                }))}
                icon={CheckSquare}
              />
              <SimpleList
                empty="No timesheet entries."
                items={(employee.timesheets || []).slice(-10).reverse().map((t: any) => ({
                  id: t.id,
                  primary: `${t.hours}h on ${t.date}`,
                  secondary: `${t.description || 'Logged time'} · ${t.isApproved ? 'approved' : 'pending'}`,
                }))}
                icon={Clock}
              />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

const InfoTile: React.FC<{ icon: React.ComponentType<{ className?: string }>; label: string; value?: string }> = ({
  icon: Icon,
  label,
  value,
}) => (
  <div className="panel-surface rounded-lg p-3">
    <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
      <Icon className="w-3 h-3" /> {label}
    </span>
    <span className="block text-xs text-[var(--text-primary)] font-medium mt-1 truncate">{value || '—'}</span>
  </div>
);

const SimpleList: React.FC<{
  items: Array<{ id: string; primary: string; secondary: string }>;
  empty: string;
  icon: React.ComponentType<{ className?: string }>;
}> = ({ items, empty, icon: Icon }) => {
  if (items.length === 0) {
    return <div className="text-xs text-[var(--text-muted)] py-6 text-center">{empty}</div>;
  }
  return (
    <ul className="panel-surface rounded-lg divide-y divide-[var(--border-subtle)] overflow-hidden">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
          <Icon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <div className="min-w-0">
            <span className="block text-xs text-[var(--text-primary)] truncate">{item.primary}</span>
            <span className="block text-[11px] text-[var(--text-muted)] truncate">{item.secondary}</span>
          </div>
        </li>
      ))}
    </ul>
  );
};
