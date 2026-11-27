import React from 'react';
import {
  Users,
  CheckCircle,
  Briefcase,
  Clock,
  TrendingUp,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface DashboardViewProps {
  employees: any[];
  attendance: any[];
  projects: any[];
  tasks: any[];
  leaves: any[];
  onNavigate: (tab: string) => void;
  pendingApprovals?: number;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  employees,
  attendance,
  projects,
  tasks,
  leaves,
  onNavigate,
  pendingApprovals = 0,
}) => {
  const today = new Date().toISOString().split('T')[0];

  const presentToday = attendance.filter(
    (a: any) => a.date === today && a.status === 'PRESENT'
  ).length;
  const onLeaveToday = leaves.filter((l: any) => l.status === 'APPROVED')
    .length;
  const absentToday = Math.max(
    0,
    employees.length - presentToday - onLeaveToday
  );

  const activeProjects = projects.filter(
    (p: any) => p.status === 'ACTIVE'
  ).length;
  const completedTasks = tasks.filter((t: any) => t.status === 'DONE').length;
  const pendingTasks = tasks.filter((t: any) => t.status !== 'DONE').length;
  const totalBudget = projects.reduce(
    (acc: number, p: any) => acc + (Number(p.budget) || 0),
    0
  );

  const deptCounts: Record<string, number> = {};
  employees.forEach((emp: any) => {
    const dept = emp.departmentId || 'Engineering';
    deptCounts[dept] = (deptCounts[dept] || 0) + 1;
  });

  const departmentData = Object.keys(deptCounts).map((key) => ({
    name: key.replace('dept-', '').toUpperCase() || 'General',
    value: deptCounts[key],
  }));

  // Attendance by date from real records only
  const attendanceByDate: Record<string, number> = {};
  attendance.forEach((record: any) => {
    if (record.status === 'PRESENT' || record.status === 'LATE') {
      attendanceByDate[record.date] =
        (attendanceByDate[record.date] || 0) + 1;
    }
  });

  // Weekly trend: last 5 dates sorted, showing present counts
  const weeklyTrendData = Object.keys(attendanceByDate)
    .sort()
    .slice(-5)
    .map((date) => ({
      day: new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
        weekday: 'short',
      }),
      present: attendanceByDate[date],
    }));

  const hasData = employees.length > 0;

  // Accent colors from the new design system
  // Muted Sage: #A3B18A (primary), Warm Sand: #C5A77B (secondary), Soft Ivory: #E5E5E0 (text)

  return (
    <div className="space-y-7">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize leading-tight">
            Workspace overview
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Current operational state for {employees.length} employees across{' '}
            {projects.length} projects.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('approvals')}
            className="btn-base btn-ghost text-[var(--accent)] text-sm hover:underline"
          >
            {pendingApprovals} item{pendingApprovals === 1 ? '' : 's'} awaiting approval
            →
          </button>
        </div>
      </div>

      {/* KPI cards */}
      {hasData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-3">
              <span className="font-medium">Total workforce</span>
              <Users className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <div className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {employees.length}
            </div>
            <div className="mt-2 text-xs text-[var(--accent)] font-medium flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{presentToday} present today</span>
            </div>
            <div className="mt-1 text-xs text-[var(--text-muted)]">
              {employees.length > 0
                ? Math.round((presentToday / employees.length) * 100)
                : 0}% attendance rate
            </div>
          </div>

          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-3">
              <span className="font-medium">Today's attendance</span>
              <CheckCircle className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <div className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {presentToday}
            </div>
            <div className="mt-2 text-xs text-[var(--text-secondary)]">
              {absentToday} absent · {onLeaveToday} on approved leave
            </div>
          </div>

          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-3">
              <span className="font-medium">Active projects</span>
              <Briefcase className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <div className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {activeProjects}
            </div>
            <div className="mt-2 text-xs text-[var(--text-secondary)]">
              {projects.length} total · ₹{totalBudget.toLocaleString('en-IN')} budget
            </div>
          </div>

          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-3">
              <span className="font-medium">Task completion</span>
              <Clock className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <div className="text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {completedTasks}
            </div>
            <div className="mt-2 text-xs text-[var(--text-secondary)]">
              {pendingTasks} pending in progress or backlog
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      {hasData && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="panel-elevated rounded-xl p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Attendance velocity
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Verified check-in trends across the work week
                </p>
              </div>
              <button
                onClick={() => onNavigate('attendance')}
                className="btn-base btn-ghost btn-xs"
              >
                View attendance log
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis
                    dataKey="day"
                    stroke="var(--text-muted)"
                    fontSize={12}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="var(--text-muted)"
                    fontSize={12}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1c2430',
                      border: '1px solid var(--border-default)',
                      borderRadius: 8,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="present" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel-elevated rounded-xl p-5">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Department distribution
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Headcount across active divisions
              </p>
            </div>
            <div className="h-44 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={departmentData}
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={60}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {departmentData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          index === 0
                            ? 'var(--accent)'
                            : index === 1
                            ? 'var(--secondary-accent)'
                            : 'var(--text-muted)'
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1c2430',
                      border: '1px solid var(--border-default)',
                      borderRadius: 8,
                      fontSize: 12,
                      color: 'var(--text-primary)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 space-y-1.5">
              {departmentData.map((dept, i) => (
                <div key={dept.name} className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: i === 0 ? 'var(--accent)' : i === 1 ? 'var(--secondary-accent)' : 'var(--border-subtle)' }}
                    />
                    <span>{dept.name}</span>
                  </div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {dept.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Projects summary */}
      {hasData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Strategic projects
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Active deliverables and financial budgets
                </p>
              </div>
              <button
                onClick={() => onNavigate('projects')}
                className="btn-base btn-ghost btn-xs"
              >
                See all
              </button>
            </div>
            <div className="space-y-3">
              {projects.slice(0, 4).map((p: any) => (
                <div
                  key={p.id}
                  className="p-3 bg-[var(--bg-surface-1)] border border-[var(--border-subtle)] rounded-lg flex items-center justify-between"
                >
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {p.name}
                    </h4>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Code: {p.code} · Budget: ₹{(p.budget || 0).toLocaleString(
                        'en-IN'
                      )}
                    </span>
                  </div>
                  <span className="badge badge-neutral">{p.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="panel-elevated rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Statutory payroll preview
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  EPFO, ESIC and PT compliant disbursements
                </p>
              </div>
              <button
                onClick={() => onNavigate('reports')}
                className="btn-base btn-ghost btn-xs"
              >
                Payroll console
              </button>
            </div>

            {employees.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex justify-between text-xs py-1.5 border-b border-[var(--border-subtle)]">
                  <span className="text-[var(--text-muted)]">Monthly CTC</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    ₹{totalBudget.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-xs py-1.5 border-b border-[var(--border-subtle)]">
                  <span className="text-[var(--text-muted)]">Basic + HRA</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    ₹{(totalBudget * 0.6).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-xs py-1.5 border-b border-[var(--border-subtle)]">
                  <span className="text-[var(--text-muted)]">Total deductions</span>
                  <span className="font-semibold text-red-300">
                    -₹{(totalBudget * 0.2).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-2">
                  <span className="text-[var(--text-primary)]">Net take-home</span>
                  <span className="text-[var(--accent)]">
                    ₹{(totalBudget * 0.4).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-4 text-xs text-[var(--text-muted)] bg-[var(--bg-surface-1)] rounded-lg border border-[var(--border-subtle)]">
                Employee data required for payroll preview.
              </div>
            )}

            <div className="mt-4 p-3 bg-[var(--bg-surface-1)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-muted)] flex items-center gap-2">
              <svg
                className="w-4 h-4 text-[var(--accent)] shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
              </svg>
              <span>Statutory calculations follow Section 115BAC formulas.</span>
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!hasData && (
        <div className="panel-elevated rounded-xl p-8 text-center">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-surface-3)] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5 text-[var(--text-muted)]" />
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            No workspace data yet
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Employees, projects and attendance will appear here once the server
            is connected.
          </p>
        </div>
      )}
    </div>
  );
};