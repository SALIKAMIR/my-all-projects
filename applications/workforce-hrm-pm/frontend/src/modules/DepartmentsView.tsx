import React, { useState } from 'react';
import { Plus, Users, Building2 } from 'lucide-react';
import { apiRequest } from '../services/api';

interface DepartmentsViewProps {
  departments: any[];
  employees: any[];
  onRefresh: () => void;
}

export const DepartmentsView: React.FC<DepartmentsViewProps> = ({
  departments,
  employees,
  onRefresh,
}) => {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiRequest('/departments', {
        method: 'POST',
        body: JSON.stringify({ name, code }),
      });
      setShowAddModal(false);
      setName('');
      setCode('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to create department');
    } finally {
      setLoading(false);
    }
  };

  const deptStats = departments.map((dept) => {
    const members = employees.filter((e) => e.departmentId === dept.id);
    const totalSalary = members.reduce((acc, e) => acc + (Number(e.monthlySalary) || 0), 0);
    return {
      ...dept,
      memberCount: members.length,
      totalSalary,
      activeCount: members.filter((e) => e.employmentStatus === 'ACTIVE').length,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Departments & teams</h2>
          <p className="text-xs text-[var(--text-muted)]">Business divisions, team allocations and organizational hierarchy.</p>
        </div>

        <button onClick={() => setShowAddModal(true)} className="btn-base btn-primary">
          <Plus className="w-4 h-4" />
          New department
        </button>
      </div>

      {departments.length === 0 ? (
        <div className="panel-elevated rounded-xl p-8 text-center">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
            <Building2 className="w-5 h-5 text-[var(--text-muted)]" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">No departments yet</h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">Create the first department to organize the company.</p>
          <button onClick={() => setShowAddModal(true)} className="btn-base btn-primary mt-4">
            <Plus className="w-4 h-4" />
            Create department
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {deptStats.map((dept) => (
            <div key={dept.id} className="panel-elevated rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-bold text-xs">
                  {dept.code || 'DEP'}\                </div>
                <span className="badge badge-neutral">{dept.memberCount} members</span>
              </div>

              <h3 className="text-sm font-semibold text-[var(--text-primary)]">{dept.name}</h3>
              <div className="mt-2 space-y-1.5 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>{dept.activeCount} active employees</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--text-muted)]">Monthly workforce cost:</span>
                  <span className="font-semibold text-[var(--text-primary)]">₹{dept.totalSalary.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-panel">
            <div className="modal-header">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">Create department</h3>
              <button onClick={() => setShowAddModal(false)} className="btn-base btn-ghost btn-xs">
                &times;
              </button>
            </div>

            <form onSubmit={handleCreateDepartment} className="space-y-4">
              <div className="modal-body">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Department name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Finance & Compliance"
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Code / prefix</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. FIN"
                    className="input-base uppercase"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-base btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={loading} className="btn-base btn-primary">
                  {loading ? 'Creating…' : 'Save department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
