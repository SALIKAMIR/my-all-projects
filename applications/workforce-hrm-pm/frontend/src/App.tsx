import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';

// Lazy-loaded feature modules for code splitting and refresh-safe deep links
const DashboardView = lazy(() => import('./modules/DashboardView').then((m) => ({ default: m.DashboardView })));
const ApprovalsView = lazy(() => import('./modules/ApprovalsView').then((m) => ({ default: m.ApprovalsView })));
const EmployeesView = lazy(() => import('./modules/EmployeesView').then((m) => ({ default: m.EmployeesView })));
const DepartmentsView = lazy(() => import('./modules/DepartmentsView').then((m) => ({ default: m.DepartmentsView })));
const AttendanceView = lazy(() => import('./modules/AttendanceView').then((m) => ({ default: m.AttendanceView })));
const LeaveView = lazy(() => import('./modules/LeaveView').then((m) => ({ default: m.LeaveView })));
const PayrollView = lazy(() => import('./modules/PayrollView').then((m) => ({ default: m.PayrollView })));
const ProjectsView = lazy(() => import('./modules/ProjectsView').then((m) => ({ default: m.ProjectsView })));
const KanbanView = lazy(() => import('./modules/KanbanView').then((m) => ({ default: m.KanbanView })));
const TasksView = lazy(() => import('./modules/TasksView').then((m) => ({ default: m.TasksView })));
const TimesheetsView = lazy(() => import('./modules/TimesheetsView').then((m) => ({ default: m.TimesheetsView })));
const NotificationsView = lazy(() => import('./modules/NotificationsView').then((m) => ({ default: m.NotificationsView })));
const ReportsView = lazy(() => import('./modules/ReportsView').then((m) => ({ default: m.ReportsView })));
const ChatView = lazy(() => import('./modules/ChatView').then((m) => ({ default: m.ChatView })));
const AiAssistantView = lazy(() => import('./modules/AiAssistantView').then((m) => ({ default: m.AiAssistantView })));
const RecruitmentView = lazy(() => import('./modules/RecruitmentView').then((m) => ({ default: m.RecruitmentView })));

const pageMeta: Record<string, { title: string; breadcrumb: string }> = {
  dashboard: { title: 'Executive Workspace', breadcrumb: 'Overview' },
  approvals: { title: 'Approvals Inbox', breadcrumb: 'Overview' },
  employees: { title: 'Employee Directory', breadcrumb: 'People & HR' },
  departments: { title: 'Departments & Teams', breadcrumb: 'People & HR' },
  attendance: { title: 'Attendance & Daily Logs', breadcrumb: 'People & HR' },
  leave: { title: 'Leave Management', breadcrumb: 'People & HR' },
  payroll: { title: 'Payroll Console', breadcrumb: 'People & HR' },
  projects: { title: 'Project Portfolio', breadcrumb: 'Project Management' },
  tasks: { title: 'My Tasks', breadcrumb: 'Project Management' },
  kanban: { title: 'Task Board', breadcrumb: 'Project Management' },
  timesheets: { title: 'Timesheets & Hours', breadcrumb: 'Project Management' },
  notifications: { title: 'Notifications', breadcrumb: 'Collaboration' },
  chat: { title: 'Team Chat', breadcrumb: 'Collaboration' },
  ai: { title: 'AI Assistant', breadcrumb: 'Insights' },
  recruitment: { title: 'Recruitment (ATS)', breadcrumb: 'People & HR' },
  reports: { title: 'Reports & Analytics', breadcrumb: 'Insights' },
};

export default function App() {
  const location = useLocation();
  const navigateRouter = useNavigate();

  const activeTab = (location.pathname.replace(/^\//, '').split('/')[0] || 'dashboard');
  const meta = pageMeta[activeTab] ?? pageMeta.dashboard;

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Core data states
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [timeEntries, setTimeEntries] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [payrollRuns, setPayrollRuns] = useState<any[]>([]);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const connected = true;

  // Payroll simulator state
  const [payrollGross, setPayrollGross] = useState('50000');
  const [payrollCalc, setPayrollCalc] = useState<any>(null);

  const navigate = useCallback((tab: string) => {
    navigateRouter(`/${tab}`);
    setMobileNavOpen(false);
  }, [navigateRouter]);

  const invalidate = useCallback(async () => {
    try {
      const [empRes, deptRes, attRes, leaveRes, projRes, taskRes, timeRes, notifRes, payrollRes, chatRes] = await Promise.all([
        fetch('/api/v1/employees').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/departments').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/attendance').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/leaves').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/projects').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/tasks').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/timesheets').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/notifications').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/payroll/runs').then(r => r.json()).catch(() => ({ data: [] })),
        fetch('/api/v1/chat/messages').then(r => r.json()).catch(() => ({ data: [] })),
      ]);

      setEmployees(empRes?.data ?? []);
      setDepartments(deptRes?.data ?? []);
      setAttendance(attRes?.data ?? []);
      setLeaves(leaveRes?.data ?? []);
      setProjects(projRes?.data ?? []);
      setTasks(taskRes?.data ?? []);
      setTimeEntries(timeRes?.data ?? []);
      setNotifications(notifRes?.data ?? []);
      setPayrollRuns(payrollRes?.data ?? []);
      setChatMessages(chatRes?.data ?? []);
    } catch (e) {
      console.error('Failed to refresh workspace data:', e);
    }
  }, []);

  // Payroll preview
  useEffect(() => {
    const salary = Number(payrollGross) || 0;
    if (salary <= 0) { setPayrollCalc(null); return; }
    fetch('/api/v1/payroll/calculate-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthlySalary: salary }),
    })
      .then(r => r.json())
      .then(j => setPayrollCalc(j?.data ?? null))
      .catch(() => setPayrollCalc(null));
  }, [payrollGross]);

  useEffect(() => {
    invalidate();
  }, [invalidate]);

  const pendingApprovals = leaves.filter((l: any) => l.status === 'PENDING').length
    + timeEntries.filter((t: any) => !t.isApproved).length
    + tasks.filter((t: any) => t.status === 'IN_REVIEW').length;

  const handleSendChat = async (msg: string) => {
    try {
      await fetch('/api/v1/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, senderName: 'Salik Amir' }),
      });
      invalidate();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans antialiased">
      <div
        className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm lg:hidden"
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />

      <Sidebar
        activeTab={activeTab}
        setActiveTab={navigate}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        organizationName="Acme Global Enterprises"
        pendingApprovals={pendingApprovals}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        userInitials={'SA'}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden transition-all duration-200">
        <Topbar
          pageTitle={meta.title}
          breadcrumb={meta.breadcrumb}
          user='Salik Amir'
          unreadNotificationsCount={notifications.filter((n: any) => !n.read).length}
          pendingApprovals={pendingApprovals}
          onNavigate={navigate}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-5 md:p-7">
          <div className="max-w-7xl mx-auto space-y-7">
            <Suspense fallback={
              <div className="space-y-4" aria-busy="true">
                <div className="h-8 w-56 rounded-lg bg-[var(--bg-surface-2)] animate-pulse" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 rounded-xl bg-[var(--bg-surface-1)] animate-pulse" />
                  ))}
                </div>
              </div>
            }>
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardView employees={employees} attendance={attendance} projects={projects} tasks={tasks} leaves={leaves} onNavigate={navigate} pendingApprovals={pendingApprovals} />} />
                <Route path="/approvals" element={<ApprovalsView onRefresh={invalidate} />} />
                <Route path="/employees" element={<EmployeesView employees={employees} departments={departments} onRefresh={invalidate} />} />
                <Route path="/departments" element={<DepartmentsView departments={departments} employees={employees} onRefresh={invalidate} />} />
                <Route path="/attendance" element={<AttendanceView attendance={attendance} employees={employees} onRefresh={invalidate} />} />
                <Route path="/leave" element={<LeaveView leaves={leaves} employees={employees} onRefresh={invalidate} />} />
                <Route path="/payroll" element={<PayrollView employees={employees} payrollCalc={payrollCalc} payrollRuns={payrollRuns} payrollGross={payrollGross} setPayrollGross={setPayrollGross} onRefresh={invalidate} />} />
                <Route path="/projects" element={<ProjectsView projects={projects} employees={employees} onRefresh={invalidate} />} />
                <Route path="/tasks" element={<TasksView tasks={tasks} projects={projects} employees={employees} onRefresh={invalidate} />} />
                <Route path="/kanban" element={<KanbanView tasks={tasks} />} />
                <Route path="/timesheets" element={<TimesheetsView timeEntries={timeEntries} projects={projects} tasks={tasks} employees={employees} onRefresh={invalidate} />} />
                <Route path="/notifications" element={<NotificationsView notifications={notifications} onRefresh={invalidate} />} />
                <Route path="/chat" element={<ChatView chatMessages={chatMessages} user={{ fullName: 'Salik Amir' }} onSendMessage={handleSendChat} connected={connected} />} />
                <Route path="/ai" element={<AiAssistantView />} />
                <Route path="/recruitment" element={<RecruitmentView onRefresh={invalidate} />} />
                <Route path="/reports" element={<ReportsView employees={employees} projects={projects} tasks={tasks} timeEntries={timeEntries} />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
