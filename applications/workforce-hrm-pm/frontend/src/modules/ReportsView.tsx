import React from 'react';
import { Download, Users, DollarSign, Clock, BarChart3 } from 'lucide-react';

interface ReportsViewProps {
  employees: any[];
  projects: any[];
  tasks: any[];
  timeEntries: any[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  employees,
  projects,
  tasks,
  timeEntries,
}) => {
  const totalBudget = projects.reduce((acc, p) => acc + (Number(p.budget) || 0), 0);
  const totalHours = timeEntries.reduce((acc, t) => acc + (Number(t.hours) || 0), 0);
  const completedTasks = tasks.filter((t) => t.status === 'DONE').length;

  const exportCSV = (data: any[], filename: string) => {
    if (data.length === 0) {
      alert('No data available to export');
      return;
    }
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map((obj) =>
      Object.values(obj).map((val) => {
        const str = String(val ?? '');
        return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
      }).join(',')
    );
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filename}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const stats = [
    { icon: Users, label: 'Employee records', value: `${employees.length}`, accent: 'var(--accent)' },
    { icon: DollarSign, label: 'Project budget', value: `₹${totalBudget.toLocaleString('en-IN')}`, accent: 'blue' },
    { icon: Clock, label: 'Logged hours', value: `${totalHours} hrs`, accent: 'var(--status-warning)' },
    { icon: BarChart3, label: 'Completed tasks', value: `${completedTasks}`, accent: 'var(--accent)' },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Reports & analytics</h2>
          <p className="text-xs text-[var(--text-muted)]">Export audited CSV data for workforce, projects and timesheet logs.</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="panel-surface rounded-xl p-4 text-center">
            <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-2" style={stat.accent === 'blue' ? { color: 'var(--status-info)' } : { color: 'var(--accent)' }}>
              <stat.icon className="w-4 h-4" />
            </div>
            <div className="text-xl font-bold text-[var(--text-primary)] tracking-tight">{stat.value}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="panel-surface rounded-xl p-5">
          <div className="flex items-center gap-2 text-[var(--accent)] mb-4">
            <Users className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Workforce & HR audit</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Active staff records, department allocations, designations and salary structures.
          </p>
          <div className="text-xs text-[var(--text-secondary)] mb-4 font-medium">
            Headcount: {employees.length} active records
          </div>
          <button onClick={() => exportCSV(employees, 'essenziat-workforce-report')} className="btn-base btn-secondary w-full">
            <Download className="w-3.5 h-3.5" />
            Download workforce CSV
          </button>
        </div>

        <div className="panel-surface rounded-xl p-5">
          <div className="flex items-center gap-2 text-blue-300 mb-4">
            <DollarSign className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Project portfolio & budgets</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Deliverables, timelines, status progressions and total capital allocations.
          </p>
          <div className="text-xs text-[var(--text-secondary)] mb-4 font-medium">
            Total budget: ₹{totalBudget.toLocaleString('en-IN')}
          </div>
          <button onClick={() => exportCSV(projects, 'essenziat-projects-report')} className="btn-base btn-secondary w-full">
            <Download className="w-3.5 h-3.5" />
            Download projects CSV
          </button>
        </div>

        <div className="panel-surface rounded-xl p-5">
          <div className="flex items-center gap-2 text-[var(--status-warning)] mb-4">
            <Clock className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Timesheets & hours audit</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Logged staff hours, task-level tracking and date-specific project contributions.
          </p>
          <div className="text-xs text-[var(--text-secondary)] mb-4 font-medium">
            Logged: {totalHours} total work hours
          </div>
          <button onClick={() => exportCSV(timeEntries, 'essenziat-timesheets-report')} className="btn-base btn-secondary w-full">
            <Download className="w-3.5 h-3.5" />
            Download timesheets CSV
          </button>
        </div>
      </div>
    </div>
  );
};
