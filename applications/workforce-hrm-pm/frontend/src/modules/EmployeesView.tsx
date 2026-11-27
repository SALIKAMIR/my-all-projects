import React, { useState } from 'react';
import { Search, Mail, Building, Briefcase, UserPlus } from 'lucide-react';
import { EmployeeProfileDrawer } from '../components/EmployeeProfileDrawer';

interface EmployeesViewProps {
  employees: any[];
  departments: any[];
  onRefresh: () => void;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({
  employees,
  departments,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  // Helper to get department name
  const getDeptName = (deptId: string) => {
    const dept = departments.find((d) => d.id === deptId);
    return dept?.name || 'Engineering';
  };

  const filteredEmployees = employees.filter((emp) => {
    const text = `${emp.firstName} ${emp.lastName} ${emp.email} ${emp.designation}`.toLowerCase();
    const matchesSearch = search.trim() === '' || text.includes(search.toLowerCase());
    const matchesDept = selectedDept === 'ALL' || emp.departmentId === selectedDept;
    return matchesSearch && matchesDept;
  });

  if (employees.length === 0 && departments.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Employee directory</h2>
          <p className="text-xs text-[var(--text-muted)]">Manage employee records, roles, departments and payroll details.</p>
        </div>

        <div className="panel-elevated rounded-xl p-8 text-center">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
            <UserPlus className="w-5 h-5 text-[var(--text-muted)]" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">No employees on record</h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">Employee records will appear once connected.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Employee directory</h2>
          <p className="text-xs text-[var(--text-muted)]">
            {employees.length} employees · {departments.length} departments
          </p>
        </div>
      </div>

      <div className="panel-surface rounded-xl overflow-hidden">
        <div className="p-3 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email or role…"
              className="input-base w-full pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--text-muted)]">Department:</span>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="input-base"
            >
              <option value="ALL">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table-clean">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Designation</th>
                <th>Department</th>
                <th>Status</th>
                <th>Joining date</th>
                <th className="text-right">Compensation</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp) => (
                <tr
                  key={emp.id}
                  onClick={() => setSelectedEmployeeId(emp.id)}
                  className="cursor-pointer transition-colors hover:bg-white/[0.02]"
                  title={`Open ${emp.firstName} ${emp.lastName}'s profile`}
                >
                  <td>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-bold shrink-0">
                        {emp.firstName.charAt(0)}
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--text-primary)] block leading-tight">
                          {emp.firstName} {emp.lastName}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3" /> {emp.email}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>{emp.designation}</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                      <Building className="w-3.5 h-3.5" />
                      <span>{getDeptName(emp.departmentId || 'dept-eng')}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${emp.employmentStatus === 'ACTIVE' ? 'badge-accent' : 'badge-neutral'}`}>
                      {emp.employmentStatus}
                    </span>
                  </td>
                  <td className="text-[var(--text-secondary)]">{emp.joiningDate}</td>
                  <td className="text-right font-medium text-[var(--text-primary)]">
                    ₹{(emp.monthlySalary || 0).toLocaleString('en-IN')}/mo
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredEmployees.length === 0 && (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
            No employees match the current search or filter.
          </div>
        )}
      </div>

      <EmployeeProfileDrawer
        employeeId={selectedEmployeeId}
        departments={departments}
        onClose={() => setSelectedEmployeeId(null)}
        onRefresh={onRefresh}
      />
    </div>
  );
};