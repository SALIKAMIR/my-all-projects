import express, { Request, Response, Express } from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { WebSocketServer, WebSocket } from 'ws';
import bcrypt from 'bcryptjs';
import {
  RegisterSchema,
  LoginSchema,
  RoleName,
  ResourceModule,
  PermissionAction,
  AttendanceStatus,
  LeaveStatus,
  ProjectStatus,
  TaskStatus,
  TaskPriority,
} from '@essenziat/workforce-shared';
import { requireAuth, requirePermission, generateToken, AuthenticatedRequest } from './middleware/auth';
import { calculateIndianPayroll } from './services/payroll.service';
import { persistentFileStore, db } from './db/index';

const app: Express = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(helmet());
const allowedOrigins = (process.env.APP_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Server-to-server and same-origin requests have no Origin header.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed'));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));

// Multi-Tenant Data Store Contract
export interface OrgStore {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  departments: Array<{ id: string; name: string; code: string }>;
  employees: Array<{
    id: string;
    employeeId: string;
    firstName: string;
    lastName: string;
    email: string;
    departmentId: string;
    designation: string;
    employmentType: string;
    employmentStatus: string;
    joiningDate: string;
    skills: string[];
    monthlySalary: number;
  }>;
  attendance: Array<{
    id: string;
    employeeId: string;
    date: string;
    checkIn: string;
    checkOut?: string;
    status: AttendanceStatus;
    totalHours: number;
  }>;
  leaves: Array<{
    id: string;
    employeeId: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    totalDays: number;
    reason: string;
    status: LeaveStatus;
  }>;
  payrollRuns: Array<{
    id: string;
    month: number;
    year: number;
    status: string;
    totalGross: number;
    totalNet: number;
    payslips: any[];
  }>;
  projects: Array<{
    id: string;
    name: string;
    code: string;
    description: string;
    status: ProjectStatus;
    budget: number;
    startDate: string;
    endDate: string;
    managerId?: string;
  }>;
  tasks: Array<{
    id: string;
    projectId: string;
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    assigneeId?: string;
    estimatedHours: number;
    actualHours: number;
    dueDate?: string;
  }>;
  timeEntries: Array<{
    id: string;
    projectId: string;
    taskId?: string;
    employeeId: string;
    date: string;
    hours: number;
    description: string;
    isApproved: boolean;
  }>;
  chatMessages: Array<{
    id: string;
    channelId: string;
    senderName: string;
    message: string;
    timestamp: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    category: string;
    read: boolean;
    createdAt: string;
  }>;
  workflows: Array<{
    id: string;
    name: string;
    trigger: string;
    actions: any[];
    isActive: boolean;
  }>;
  jobOpenings?: Array<{
    id: string;
    title: string;
    departmentId?: string;
    openings: number;
    status: string;
    description: string;
    requirements?: string;
  }>;
  candidates?: Array<{
    id: string;
    jobOpeningId?: string;
    fullName: string;
    email: string;
    phone?: string;
    stage: string;
    notes?: string;
  }>;
  activityLog?: Array<{
    id: string;
    type: string;
    message: string;
    actorId?: string;
    entityType?: string;
    entityId?: string;
    createdAt: string;
  }>;
  subscription: {
    planTier: string;
    employeeLimit: number;
    projectLimit: number;
    status: string;
  };
}

// Global Collections
export const usersDb: Array<{
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  organizationId: string;
  role: RoleName;
}> = [];

export const organizationsDb = new Map<string, OrgStore>();

// Helper to persist in file store when changes occur
function persistTenantState(orgId: string) {
  const org = organizationsDb.get(orgId);
  if (!org) return false;

  try {
    persistentFileStore.state[`tenant:${org.id}`] = [org];
    persistentFileStore.save();
    return true;
  } catch (err) {
    console.error(`[Persistence] Failed to persist organization ${orgId}:`, err);
    return false;
  }
}

function persistUsers() {
  try {
    persistentFileStore.state['__users'] = usersDb as any[];
    persistentFileStore.save();
    return true;
  } catch (err) {
    console.error('[Persistence] Failed to persist users:', err);
    return false;
  }
}

/**
 * Re-hydrate tenant state and users from the durable store on boot.
 * Without this every restart threw away saved employees, tasks and approvals
 * and replaced them with the seed organization.
 */
function hydrateFromPersistentStore() {
  let tenants = 0;

  for (const [key, value] of Object.entries(persistentFileStore.state)) {
    if (key === '__users') {
      if (Array.isArray(value)) {
        for (const u of value as any[]) {
          if (u?.id && u?.email && !usersDb.some((existing) => existing.email === u.email)) {
            usersDb.push(u);
          }
        }
      }
      continue;
    }

    if (!Array.isArray(value) || value.length === 0) continue;
    const org = value[0] as OrgStore;
    if (org && typeof org.id === 'string' && Array.isArray(org.employees) && Array.isArray(org.projects)) {
      organizationsDb.set(org.id, {
        ...org,
        activityLog: Array.isArray(org.activityLog) ? org.activityLog : [],
        jobOpenings: Array.isArray((org as any).jobOpenings) ? (org as any).jobOpenings : [],
        candidates: Array.isArray((org as any).candidates) ? (org as any).candidates : [],
      });
      tenants += 1;
    }
  }

  return tenants;
}

function logActivity(
  org: OrgStore,
  entry: { type: string; message: string; actorId?: string; entityType?: string; entityId?: string }
) {
  if (!Array.isArray(org.activityLog)) org.activityLog = [];
  org.activityLog.unshift({
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...entry,
  });
  org.activityLog = org.activityLog.slice(0, 200);
}

// Default Seed Setup
const defaultOrgId = 'org-demo-1001';
const defaultUserId = 'usr-admin-01';

function buildDefaultOrganization(): OrgStore {
  const today = new Date().toISOString().split('T')[0];

  return {
    id: defaultOrgId,
    name: 'Acme Global Enterprises',
    slug: 'acme-global',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    departments: [
      { id: 'dept-eng', name: 'Engineering', code: 'ENG' },
      { id: 'dept-hr', name: 'Human Resources', code: 'HR' },
      { id: 'dept-prod', name: 'Product Management', code: 'PROD' },
    ],
    employees: [
      {
        id: 'emp-01',
        employeeId: 'EMP-1001',
        firstName: 'Salik',
        lastName: 'Amir',
        email: 'salikamir12214@gmail.com',
        departmentId: 'dept-eng',
        designation: 'Staff Software Architect',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        joiningDate: '2023-01-15',
        skills: ['TypeScript', 'React', 'PostgreSQL', 'Node.js', 'System Architecture'],
        monthlySalary: 120000,
      },
      {
        id: 'emp-02',
        employeeId: 'EMP-1002',
        firstName: 'Priya',
        lastName: 'Patel',
        email: 'priya@acme.com',
        departmentId: 'dept-hr',
        designation: 'Senior HR Specialist',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        joiningDate: '2023-04-10',
        skills: ['Talent Acquisition', 'Statutory Compliance', 'Employee Relations'],
        monthlySalary: 75000,
      },
      {
        id: 'emp-03',
        employeeId: 'EMP-1003',
        firstName: 'Rohan',
        lastName: 'Verma',
        email: 'rohan@acme.com',
        departmentId: 'dept-prod',
        designation: 'Lead Technical PM',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        joiningDate: '2023-06-01',
        skills: ['Agile', 'Scrum', 'Jira', 'Sprint Planning', 'Risk Analysis'],
        monthlySalary: 95000,
      },
    ],
    attendance: [
      {
        id: 'att-01',
        employeeId: 'emp-01',
        date: today,
        checkIn: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        status: AttendanceStatus.PRESENT,
        totalHours: 4.0,
      },
      {
        id: 'att-02',
        employeeId: 'emp-02',
        date: today,
        checkIn: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
        status: AttendanceStatus.PRESENT,
        totalHours: 5.0,
      },
    ],
    leaves: [
      {
        id: 'lev-01',
        employeeId: 'emp-03',
        leaveType: 'Annual Leave',
        startDate: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0],
        endDate: new Date(Date.now() + 86400000 * 5).toISOString().split('T')[0],
        totalDays: 2,
        reason: 'Personal family event',
        status: LeaveStatus.PENDING,
      },
    ],
    payrollRuns: [],
    projects: [
      {
        id: 'proj-01',
        name: 'Essenziat Enterprise Workspace Core',
        code: 'ESZ-CORE',
        description: 'Unified enterprise HRMS and Project Management platform rollout',
        status: ProjectStatus.ACTIVE,
        budget: 1500000,
        startDate: '2024-01-01',
        endDate: '2024-12-31',
        managerId: 'emp-01',
      },
      {
        id: 'proj-02',
        name: 'Statutory Compliance & Analytics',
        code: 'ESZ-STAT',
        description: 'Automated Indian payroll and workforce tax analytics integration',
        status: ProjectStatus.PLANNING,
        budget: 800000,
        startDate: '2024-04-01',
        endDate: '2024-09-30',
        managerId: 'emp-03',
      },
    ],
    tasks: [
      {
        id: 'tsk-01',
        projectId: 'proj-01',
        title: 'Architect Row-Level Multi-Tenancy Isolations',
        description: 'Implement tenant context validation and RLS enforcement hooks',
        status: TaskStatus.DONE,
        priority: TaskPriority.CRITICAL,
        assigneeId: 'emp-01',
        estimatedHours: 24,
        actualHours: 22,
        dueDate: '2024-03-30',
      },
      {
        id: 'tsk-02',
        projectId: 'proj-01',
        title: 'Design Indian Statutory Payroll Engine',
        description: 'Incorporate PF, ESI, Professional Tax, and Section 115BAC tax calculations',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        assigneeId: 'emp-01',
        estimatedHours: 32,
        actualHours: 18,
        dueDate: '2024-04-15',
      },
      {
        id: 'tsk-03',
        projectId: 'proj-01',
        title: 'Setup Premium Dark Enterprise Design System',
        description: 'Build the ESSENZIAT AURORA WORKSPACE visual identity and application shell',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        assigneeId: 'emp-03',
        estimatedHours: 16,
        actualHours: 0,
        dueDate: '2024-04-20',
      },
      {
        id: 'tsk-04',
        projectId: 'proj-02',
        title: 'Audit Form 16 Tax Deductions',
        description: 'Verify quarterly compliance documentation with certified payroll auditors',
        status: TaskStatus.BACKLOG,
        priority: TaskPriority.MEDIUM,
        assigneeId: 'emp-02',
        estimatedHours: 20,
        actualHours: 0,
        dueDate: '2024-05-10',
      },
    ],
    timeEntries: [
      {
        id: 'te-01',
        projectId: 'proj-01',
        taskId: 'tsk-01',
        employeeId: 'emp-01',
        date: today,
        hours: 4.5,
        description: 'Verified tenant context enforcement and security tests',
        isApproved: true,
      },
    ],
    chatMessages: [
      {
        id: 'msg-01',
        channelId: 'general',
        senderName: 'Salik Amir',
        message: 'Welcome to the redesigned Essenziat Workspace. The premium dark workspace is live.',
        timestamp: new Date().toISOString(),
      },
    ],
    notifications: [
      {
        id: 'notif-01',
        title: 'Task Assigned',
        message: 'You have been assigned to: Setup Premium Dark Enterprise Design System',
        category: 'TASK',
        read: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'notif-02',
        title: 'Leave Request Pending',
        message: 'Rohan Verma submitted an Annual Leave application for review',
        category: 'LEAVE',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ],
    workflows: [
      {
        id: 'wf-01',
        name: 'Leave Approval Notification Flow',
        trigger: 'LEAVE_REQUEST_SUBMITTED',
        actions: [{ type: 'NOTIFY_MANAGER', channel: 'IN_APP' }],
        isActive: true,
      },
    ],
    jobOpenings: [
      { id: 'job-01', title: 'Senior Frontend Engineer', departmentId: 'dept-eng', openings: 2, status: 'OPEN', description: 'React/TypeScript', requirements: '5+ years' },
    ],
    candidates: [
      { id: 'cand-01', jobOpeningId: 'job-01', fullName: 'Alex Morgan', email: 'alex@example.com', phone: '', stage: 'SCREENING', notes: '' },
    ],
    subscription: {
      planTier: 'ENTERPRISE',
      employeeLimit: 250,
      projectLimit: 100,
      status: 'ACTIVE',
    },
  };
}

function seedDefaultOrganization() {
  if (!organizationsDb.has(defaultOrgId)) {
    const seeded = buildDefaultOrganization();
    seeded.activityLog = [];
    organizationsDb.set(defaultOrgId, seeded);
  }

  if (!usersDb.some((u) => u.id === defaultUserId)) {
    const seedEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@essenziat.local';
    const seedPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!seedPassword) {
      // No shipped credential: an operator must opt in to creating the demo admin.
      console.warn('[seed] SEED_ADMIN_PASSWORD is not set; the demo administrator was not created.');
    } else {
      usersDb.push({
        id: defaultUserId,
        email: seedEmail,
        passwordHash: bcrypt.hashSync(seedPassword, 12),
        fullName: 'Workspace Administrator',
        organizationId: defaultOrgId,
        role: RoleName.ORGANIZATION_OWNER,
      });
    }
  }
}

const hydratedTenants = hydrateFromPersistentStore();
if (hydratedTenants > 0) {
  console.log(`[Persistence] Restored ${hydratedTenants} tenant(s) and ${usersDb.length} user(s) from disk.`);
}
seedDefaultOrganization();
persistUsers();

// Real-time WebSocket Broadcaster
wss.on('connection', (ws: WebSocket) => {
  ws.on('message', (rawData: string) => {
    try {
      const parsed = JSON.parse(rawData.toString());
      if (parsed.type === 'CHAT_MESSAGE' && parsed.organizationId) {
        const org = organizationsDb.get(parsed.organizationId);
        if (org) {
          const newMsg = {
            id: `msg-${Date.now()}`,
            channelId: parsed.channelId || 'general',
            senderName: parsed.senderName || 'Anonymous',
            message: parsed.message,
            timestamp: new Date().toISOString(),
          };
          org.chatMessages.push(newMsg);
          persistTenantState(parsed.organizationId);

          // Broadcast to connected WebSocket clients
          const payload = JSON.stringify({ type: 'NEW_CHAT_MESSAGE', data: newMsg });
          wss.clients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(payload);
            }
          });
        }
      }
    } catch (e) {
      // Ignore malformed frames
    }
  });
});

// ============================================================================
// REST API ROUTES (/api/v1)
// ============================================================================

// 1. Health check
app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Essenziat Workspace Enterprise Core',
    version: '2.0.0',
    mode: 'LIGHT_ENTERPRISE',
  });
});

// 2. Authentication & Tenant Onboarding
app.post('/api/v1/auth/register', async (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: parsed.error.format() } });
  }

  const { email, password, fullName, organizationName, timezone, currency } = parsed.data;
  if (usersDb.some((u) => u.email === email)) {
    return res.status(409).json({ success: false, error: { code: 'USER_EXISTS', message: 'Email is already registered' } });
  }

  const orgId = `org-${Date.now()}`;
  const userId = `usr-${Date.now()}`;
  const slug = organizationName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const newOrg: OrgStore = {
    id: orgId,
    name: organizationName,
    slug,
    timezone,
    currency,
    departments: [
      { id: `dept-${Date.now()}-1`, name: 'Engineering', code: 'ENG' },
      { id: `dept-${Date.now()}-2`, name: 'Operations', code: 'OPS' },
    ],
    employees: [],
    attendance: [],
    leaves: [],
    payrollRuns: [],
    projects: [],
    tasks: [],
    timeEntries: [],
    chatMessages: [],
    notifications: [
      {
        id: `notif-${Date.now()}`,
        title: 'Welcome to Essenziat Workspace',
        message: 'Your isolated organization workspace has been provisioned.',
        category: 'ORGANIZATION',
        read: false,
        createdAt: new Date().toISOString(),
      },
    ],
    workflows: [],
    jobOpenings: [],
    candidates: [],
    subscription: {
      planTier: 'STARTER',
      employeeLimit: 25,
      projectLimit: 10,
      status: 'ACTIVE',
    },
  };

  organizationsDb.set(orgId, newOrg);
  persistTenantState(orgId);

  const newUser = {
    id: userId,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    fullName,
    organizationId: orgId,
    role: RoleName.ORGANIZATION_OWNER,
  };
  usersDb.push(newUser);
  persistUsers();

  const firstName = fullName.split(' ')[0] || fullName;
  const lastName = fullName.split(' ').slice(1).join(' ') || '';

  const token = generateToken({
    userId,
    email,
    organizationId: orgId,
    role: RoleName.ORGANIZATION_OWNER,
    permissions: ['*'],
    firstName,
    lastName,
  });

  res.status(201).json({
    success: true,
    data: {
      token,
      user: { id: userId, email, fullName, role: RoleName.ORGANIZATION_OWNER },
      organization: { id: orgId, name: organizationName, slug },
    },
  });
});

app.post('/api/v1/auth/login', async (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: parsed.error.format() } });
  }

  const { email, password } = parsed.data;
  const user = usersDb.find((u) => u.email === email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } });
  }

  const org = organizationsDb.get(user.organizationId);
  const token = generateToken({
    userId: user.id,
    email: user.email,
    organizationId: user.organizationId,
    role: user.role,
    permissions: ['*'],
    firstName: user.fullName.split(' ')[0] || user.email.split('@')[0],
    lastName: user.fullName.split(' ').slice(1).join(' '),
  });

  res.json({
    success: true,
    data: {
      token,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      organization: { id: org?.id, name: org?.name, slug: org?.slug, currency: org?.currency },
    },
  });
});

app.get('/api/v1/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = usersDb.find((u) => u.id === req.user!.userId);
  const org = organizationsDb.get(req.organizationId!);
  res.json({
    success: true,
    data: {
      user: { id: user?.id, email: user?.email, fullName: user?.fullName, role: user?.role },
      organization: org,
    },
  });
});

// 3. Departments & Teams
app.get('/api/v1/departments', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.departments });
});

app.get('/api/v1/health/ready', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Essenziat Workspace Server',
    store: persistentFileStore.isPostgres() ? 'postgresql' : 'file-backed',
    pendingOrganizations: organizationsDb.size,
    defaultOrganization: organizationsDb.has('org-demo-1001') ? 'seeded' : 'missing',
  });
});

app.post('/api/v1/departments', requireAuth, requirePermission(ResourceModule.DEPARTMENT, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newDept = {
    id: `dept-${Date.now()}`,
    name: req.body.name,
    code: req.body.code || req.body.name.substring(0, 3).toUpperCase(),
  };
  org.departments.push(newDept);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newDept });
});

// 4. Employees Management
app.get('/api/v1/employees', requireAuth, requirePermission(ResourceModule.EMPLOYEE, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.employees });
});

app.post('/api/v1/employees', requireAuth, requirePermission(ResourceModule.EMPLOYEE, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newEmp = {
    id: `emp-${Date.now()}`,
    employeeId: req.body.employeeId || `EMP-${org.employees.length + 1001}`,
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    email: req.body.email,
    departmentId: req.body.departmentId || org.departments[0]?.id || 'dept-eng',
    designation: req.body.designation || 'Specialist',
    employmentType: req.body.employmentType || 'FULL_TIME',
    employmentStatus: 'ACTIVE',
    joiningDate: req.body.joiningDate || new Date().toISOString().split('T')[0],
    skills: req.body.skills || ['General'],
    monthlySalary: Number(req.body.monthlySalary) || 60000,
  };
  org.employees.push(newEmp);
  logActivity(org, {
    type: 'EMPLOYEE_CREATED',
    message: `${newEmp.firstName} ${newEmp.lastName} was added to the directory`,
    actorId: req.user?.userId,
    entityType: 'EMPLOYEE',
    entityId: newEmp.id,
  });
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newEmp });
});

const EDITABLE_EMPLOYEE_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'departmentId',
  'designation',
  'employmentType',
  'employmentStatus',
  'joiningDate',
  'skills',
  'monthlySalary',
  'managerId',
] as const;

app.get('/api/v1/employees/:id', requireAuth, requirePermission(ResourceModule.EMPLOYEE, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const employee = org.employees.find((e) => e.id === req.params.id);
  if (!employee) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Employee not found' } });

  const department = org.departments.find((d) => d.id === (employee as any).departmentId);
  res.json({
    success: true,
    data: {
      ...employee,
      departmentName: department?.name,
      attendance: org.attendance.filter((a) => a.employeeId === employee.id).slice(-30),
      leaves: org.leaves.filter((l) => l.employeeId === employee.id),
      tasks: org.tasks.filter((t) => t.assigneeId === employee.id),
      projects: org.projects.filter((p) => org.tasks.some((t) => t.projectId === p.id && t.assigneeId === employee.id)),
      timesheets: org.timeEntries.filter((t) => t.employeeId === employee.id),
    },
  });
});

app.patch('/api/v1/employees/:id', requireAuth, requirePermission(ResourceModule.EMPLOYEE, PermissionAction.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const employee = org.employees.find((e) => e.id === req.params.id);
  if (!employee) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Employee not found' } });

  if (req.body.departmentId && !org.departments.some((d) => d.id === req.body.departmentId)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_DEPARTMENT', message: 'Department does not exist' } });
  }

  const target = employee as any;
  for (const field of EDITABLE_EMPLOYEE_FIELDS) {
    if (req.body[field] !== undefined) {
      target[field] = field === 'monthlySalary' ? Number(req.body[field]) : req.body[field];
    }
  }

  logActivity(org, {
    type: 'EMPLOYEE_UPDATED',
    message: `${employee.firstName} ${employee.lastName}'s profile was updated`,
    actorId: req.user?.userId,
    entityType: 'EMPLOYEE',
    entityId: employee.id,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: employee });
});

app.delete('/api/v1/employees/:id', requireAuth, requirePermission(ResourceModule.EMPLOYEE, PermissionAction.DELETE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const employee = org.employees.find((e) => e.id === req.params.id);
  if (!employee) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Employee not found' } });

  const openTasks = org.tasks.filter((t) => t.assigneeId === employee.id && t.status !== TaskStatus.DONE && t.status !== TaskStatus.BACKLOG);
  const activeProjects = org.projects.filter((p) => p.managerId === employee.id && p.status === ProjectStatus.ACTIVE);
  if (openTasks.length > 0 || activeProjects.length > 0) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'EMPLOYEE_IN_USE',
        message: `Reassign ${openTasks.length} open task(s) and ${activeProjects.length} active project(s) before removing this employee`,
      },
    });
  }

  org.employees = org.employees.filter((e) => e.id !== employee.id);
  org.attendance = org.attendance.filter((a) => a.employeeId !== employee.id);
  logActivity(org, {
    type: 'EMPLOYEE_REMOVED',
    message: `${employee.firstName} ${employee.lastName} was removed from the directory`,
    actorId: req.user?.userId,
    entityType: 'EMPLOYEE',
    entityId: employee.id,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: { id: employee.id } });
});

// 5. Attendance Management (With true date-specific logic)
app.get('/api/v1/attendance', requireAuth, requirePermission(ResourceModule.ATTENDANCE, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const queryDate = req.query.date as string;
  const filtered = queryDate ? org.attendance.filter((a) => a.date === queryDate) : org.attendance;
  res.json({ success: true, data: filtered });
});

app.post('/api/v1/attendance/check-in', requireAuth, requirePermission(ResourceModule.ATTENDANCE, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const employeeId = req.body.employeeId || org.employees[0]?.id || 'emp-01';
  const today = new Date().toISOString().split('T')[0];

  const existing = org.attendance.find((a) => a.employeeId === employeeId && a.date === today);
  if (existing) {
    return res.status(400).json({ success: false, error: { code: 'ALREADY_CHECKED_IN', message: 'Attendance already recorded for today' } });
  }

  const record = {
    id: `att-${Date.now()}`,
    employeeId,
    date: today,
    checkIn: new Date().toISOString(),
    status: AttendanceStatus.PRESENT,
    totalHours: 0,
  };
  org.attendance.push(record);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: record });
});

app.post('/api/v1/attendance/check-out', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const employeeId = req.body.employeeId || org.employees[0]?.id || 'emp-01';
  const today = new Date().toISOString().split('T')[0];

  const record = org.attendance.find((a) => a.employeeId === employeeId && a.date === today);
  if (!record) {
    return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'No active check-in found for today' } });
  }

  record.checkOut = new Date().toISOString();
  const diffHours = (new Date(record.checkOut).getTime() - new Date(record.checkIn).getTime()) / (1000 * 3600);
  record.totalHours = Math.round(diffHours * 10) / 10;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: record });
});

// 6. Leave Management
app.get('/api/v1/leaves', requireAuth, requirePermission(ResourceModule.LEAVE, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.leaves });
});

app.post('/api/v1/leaves', requireAuth, requirePermission(ResourceModule.LEAVE, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newLeave = {
    id: `lev-${Date.now()}`,
    employeeId: req.body.employeeId || org.employees[0]?.id || 'emp-01',
    leaveType: req.body.leaveType || 'Annual Leave',
    startDate: req.body.startDate,
    endDate: req.body.endDate,
    totalDays: Number(req.body.totalDays) || 1,
    reason: req.body.reason || 'Personal reasons',
    status: LeaveStatus.PENDING,
  };
  org.leaves.push(newLeave);

  // Auto-generate notification for managers
  org.notifications.push({
    id: `notif-${Date.now()}`,
    title: 'New Leave Request',
    message: `Leave application submitted for ${newLeave.totalDays} day(s) (${newLeave.leaveType})`,
    category: 'LEAVE',
    read: false,
    createdAt: new Date().toISOString(),
  });

  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newLeave });
});

app.patch('/api/v1/leaves/:id/approve', requireAuth, requirePermission(ResourceModule.LEAVE, PermissionAction.APPROVE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const leave = org.leaves.find((l) => l.id === req.params.id);
  if (!leave) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Leave not found' } });
  leave.status = LeaveStatus.APPROVED;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: leave });
});

app.patch('/api/v1/leaves/:id/reject', requireAuth, requirePermission(ResourceModule.LEAVE, PermissionAction.APPROVE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const leave = org.leaves.find((l) => l.id === req.params.id);
  if (!leave) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Leave not found' } });
  leave.status = LeaveStatus.REJECTED;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: leave });
});

// 7. Payroll Management (Indian Statutory Formulas)
app.get('/api/v1/payroll/runs', requireAuth, requirePermission(ResourceModule.PAYROLL, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.payrollRuns });
});

app.post('/api/v1/payroll/calculate-preview', requireAuth, requirePermission(ResourceModule.PAYROLL, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const monthlySalary = Number(req.body.monthlySalary) || 50000;
  const breakdown = calculateIndianPayroll(monthlySalary);
  res.json({ success: true, data: breakdown });
});

app.post('/api/v1/payroll/run', requireAuth, requirePermission(ResourceModule.PAYROLL, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const { month, year } = req.body;

  let totalGross = 0;
  let totalNet = 0;
  const payslips = org.employees.map((emp) => {
    const calc = calculateIndianPayroll(emp.monthlySalary || 50000);
    totalGross += calc.grossMonthly;
    totalNet += calc.netTakeHomeMonthly;
    return {
      employeeId: emp.id,
      employeeName: `${emp.firstName} ${emp.lastName}`,
      ...calc,
    };
  });

  const run = {
    id: `pay-${Date.now()}`,
    month: month || new Date().getMonth() + 1,
    year: year || new Date().getFullYear(),
    status: 'PROCESSED',
    totalGross,
    totalNet,
    payslips,
  };

  org.payrollRuns.push(run);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: run });
});

// 7b. Recruitment (ATS basics)
app.get('/api/v1/recruitment/jobs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  if (!org.jobOpenings) org.jobOpenings = [];
  res.json({ success: true, data: org.jobOpenings });
});

app.post('/api/v1/recruitment/jobs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  if (!org.jobOpenings) org.jobOpenings = [];
  const job = {
    id: `job-${Date.now()}`,
    title: req.body.title || 'New Role',
    departmentId: req.body.departmentId,
    openings: Number(req.body.openings) || 1,
    status: req.body.status || 'OPEN',
    description: req.body.description || '',
    requirements: req.body.requirements || '',
  };
  org.jobOpenings.push(job);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: job });
});

app.get('/api/v1/recruitment/candidates', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  if (!org.candidates) org.candidates = [];
  res.json({ success: true, data: org.candidates });
});

app.post('/api/v1/recruitment/candidates', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  if (!org.candidates) org.candidates = [];
  const candidate = {
    id: `cand-${Date.now()}`,
    jobOpeningId: req.body.jobOpeningId,
    fullName: req.body.fullName || 'Candidate',
    email: req.body.email || '',
    phone: req.body.phone || '',
    stage: req.body.stage || 'APPLIED',
    notes: req.body.notes || '',
  };
  org.candidates.push(candidate);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: candidate });
});

app.patch('/api/v1/recruitment/candidates/:id/stage', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  if (!org.candidates) org.candidates = [];
  const candidate = org.candidates.find((c) => c.id === req.params.id);
  if (!candidate) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Candidate not found' } });
  candidate.stage = req.body.stage || candidate.stage;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: candidate });
});

// 8. Projects & Portfolio Management
app.get('/api/v1/projects', requireAuth, requirePermission(ResourceModule.PROJECT, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.projects });
});

app.post('/api/v1/projects', requireAuth, requirePermission(ResourceModule.PROJECT, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newProj = {
    id: `proj-${Date.now()}`,
    name: req.body.name,
    code: req.body.code || `PRJ-${org.projects.length + 1}`,
    description: req.body.description || '',
    status: req.body.status || ProjectStatus.PLANNING,
    budget: Number(req.body.budget) || 100000,
    startDate: req.body.startDate || new Date().toISOString().split('T')[0],
    endDate: req.body.endDate || new Date(Date.now() + 86400000 * 90).toISOString().split('T')[0],
    managerId: req.body.managerId || org.employees[0]?.id,
  };
  org.projects.push(newProj);
  logActivity(org, {
    type: 'PROJECT_CREATED',
    message: `Project ${newProj.name} was created`,
    actorId: req.user?.userId,
    entityType: 'PROJECT',
    entityId: newProj.id,
  });
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newProj });
});

// 9. Tasks & Kanban Management (6 Status Columns)
app.get('/api/v1/tasks', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const projectId = req.query.projectId as string;
  const filtered = projectId ? org.tasks.filter((t) => t.projectId === projectId) : org.tasks;
  res.json({ success: true, data: filtered });
});

app.post('/api/v1/tasks', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newTask = {
    id: `tsk-${Date.now()}`,
    projectId: req.body.projectId || org.projects[0]?.id || 'proj-01',
    title: req.body.title,
    description: req.body.description || '',
    status: req.body.status || TaskStatus.TODO,
    priority: req.body.priority || TaskPriority.MEDIUM,
    assigneeId: req.body.assigneeId,
    estimatedHours: Number(req.body.estimatedHours) || 0,
    actualHours: 0,
    dueDate: req.body.dueDate,
  };
  org.tasks.push(newTask);
  logActivity(org, {
    type: 'TASK_CREATED',
    message: `Task "${newTask.title}" was added to the board`,
    actorId: req.user?.userId,
    entityType: 'PROJECT',
    entityId: newTask.projectId,
  });
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newTask });
});

app.patch('/api/v1/tasks/:id/status', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const task = org.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Task not found' } });

  const validStatuses = [
    TaskStatus.BACKLOG,
    TaskStatus.TODO,
    TaskStatus.IN_PROGRESS,
    TaskStatus.IN_REVIEW,
    TaskStatus.DONE,
    TaskStatus.BLOCKED,
  ];

  const newStatus = req.body?.status;
  if (!newStatus || !validStatuses.includes(newStatus)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Status must be one of the supported task statuses' } });
  }

  task.status = newStatus;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: task });
});

app.post('/api/v1/tasks/:id/status', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const task = org.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Task not found' } });

  const validStatuses = [
    TaskStatus.BACKLOG,
    TaskStatus.TODO,
    TaskStatus.IN_PROGRESS,
    TaskStatus.IN_REVIEW,
    TaskStatus.DONE,
    TaskStatus.BLOCKED,
  ];

  const newStatus = req.body?.status;
  if (!newStatus || !validStatuses.includes(newStatus)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Status must be one of the supported task statuses' } });
  }

  task.status = newStatus;
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: task });
});

app.post(
  '/api/v1/migrate-from-crud',
  requireAuth,
  requirePermission(ResourceModule.ORGANIZATION, PermissionAction.MANAGE),
  (req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = req.body;
    if (!Array.isArray(rows)) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Expected an array of record objects' } });
    }

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const resource = (row.resource || row.module || '').toString();

      if (resource === 'department' && row.id) {
        const org = organizationsDb.get(req.organizationId!);
        if (org) {
          org.departments = org.departments.filter((d) => d.id !== row.id);
          const existing = org.departments.find((d) => d.id === row.id);
          if (!existing) {
            org.departments.push({
              id: row.id,
              name: row.name || row.department_name || 'Department',
              code: row.code || row.department_code || (row.name || 'DEP').substring(0, 3).toUpperCase(),
            });
          }
        }
      }

      if (resource === 'employee' && row.id) {
        const org = organizationsDb.get(req.organizationId!);
        if (org) {
          const existing = org.employees.find((e) => e.id === row.id);
          if (!existing) {
            org.employees.push({
              id: row.id,
              employeeId: row.employee_id || row.employeeId || `EMP-${org.employees.length + 1001}`,
              firstName: row.first_name || row.firstName || 'New',
              lastName: row.last_name || row.lastName || 'Employee',
              email: row.email || `${row.firstName || 'new'}@example.test`,
              departmentId: row.department_id || row.departmentId || org.departments[0]?.id || 'dept-eng',
              designation: row.designation || row.role || 'Specialist',
              employmentType: row.employment_type || row.employmentType || 'FULL_TIME',
              employmentStatus: row.employment_status || row.employmentStatus || 'ACTIVE',
              joiningDate: row.joining_date || row.joiningDate || new Date().toISOString().split('T')[0],
              skills: Array.isArray(row.skills) ? row.skills : ['General'],
              monthlySalary: Number(row.monthly_salary ?? row.monthlySalary ?? 60000),
            });
          }
        }
      }

      if (resource === 'task' && row.id) {
        const org = organizationsDb.get(req.organizationId!);
        if (org) {
          const existing = org.tasks.find((t) => t.id === row.id);
          if (!existing) {
            org.tasks.push({
              id: row.id,
              projectId: row.project_id || row.projectId || org.projects[0]?.id || 'proj-01',
              title: row.title || 'Untitled task',
              description: row.description || '',
              status: row.status || TaskStatus.TODO,
              priority: row.priority || TaskPriority.MEDIUM,
              assigneeId: row.assignee_id || row.assigneeId,
              estimatedHours: Number(row.estimated_hours ?? row.estimatedHours ?? 0),
              actualHours: Number(row.actual_hours ?? row.actualHours ?? 0),
              dueDate: row.due_date || row.dueDate,
            });
          }
        }
      }
    }

    if (rows.length > 0) {
      persistTenantState(req.organizationId!);
    }

    res.json({ success: true, message: 'Migration records applied' });
  } catch (err) {
    console.error('[Migration] Failed to apply records:', err);
    res.status(500).json({ success: false, error: { code: 'MIGRATION_ERROR', message: 'Failed to apply migration records' } });
  }
});

// 10. Timesheets & Time Tracking
app.get('/api/v1/timesheets', requireAuth, requirePermission(ResourceModule.TIMESHEET, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.timeEntries });
});

app.post('/api/v1/timesheets', requireAuth, requirePermission(ResourceModule.TIMESHEET, PermissionAction.CREATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newEntry = {
    id: `te-${Date.now()}`,
    projectId: req.body.projectId || org.projects[0]?.id || 'proj-01',
    taskId: req.body.taskId,
    employeeId: req.body.employeeId || org.employees[0]?.id || 'emp-01',
    date: req.body.date || new Date().toISOString().split('T')[0],
    hours: Number(req.body.hours) || 1,
    description: req.body.description || '',
    isApproved: false,
  };
  org.timeEntries.push(newEntry);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newEntry });
});

app.patch('/api/v1/timesheets/:id/approve', requireAuth, requirePermission(ResourceModule.TIMESHEET, PermissionAction.APPROVE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const entry = org.timeEntries.find((t) => t.id === req.params.id);
  if (!entry) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Time entry not found' } });

  entry.isApproved = req.body?.isApproved === false ? false : true;
  logActivity(org, {
    type: entry.isApproved ? 'TIMESHEET_APPROVED' : 'TIMESHEET_REOPENED',
    message: `Timesheet entry of ${entry.hours}h was ${entry.isApproved ? 'approved' : 'reopened'}`,
    actorId: req.user?.userId,
    entityType: 'TIMESHEET',
    entityId: entry.id,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: entry });
});

app.get('/api/v1/projects/:id', requireAuth, requirePermission(ResourceModule.PROJECT, PermissionAction.READ), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const project = org.projects.find((p) => p.id === req.params.id);
  if (!project) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } });

  const tasks = org.tasks.filter((t) => t.projectId === project.id);
  const timeEntries = org.timeEntries.filter((t) => t.projectId === project.id);
  const memberIds = new Set<string>();
  tasks.forEach((t) => t.assigneeId && memberIds.add(t.assigneeId));
  timeEntries.forEach((t) => memberIds.add(t.employeeId));
  if (project.managerId) memberIds.add(project.managerId);

  res.json({
    success: true,
    data: {
      ...project,
      manager: org.employees.find((e) => e.id === project.managerId),
      members: org.employees.filter((e) => memberIds.has(e.id)),
      tasks,
      timeEntries,
      loggedHours: timeEntries.reduce((sum, t) => sum + t.hours, 0),
      activity: (org.activityLog || []).filter((a) => a.entityId === project.id).slice(0, 30),
    },
  });
});

app.patch('/api/v1/projects/:id', requireAuth, requirePermission(ResourceModule.PROJECT, PermissionAction.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const project = org.projects.find((p) => p.id === req.params.id);
  if (!project) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Project not found' } });

  const validStatuses = Object.values(ProjectStatus) as string[];
  if (req.body.status !== undefined && !validStatuses.includes(req.body.status)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Unsupported project status' } });
  }
  if (req.body.managerId && !org.employees.some((e) => e.id === req.body.managerId)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_MANAGER', message: 'Manager does not exist' } });
  }

  const fields = ['name', 'code', 'description', 'status', 'budget', 'startDate', 'endDate', 'managerId'] as const;
  const target = project as any;
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      target[field] = field === 'budget' ? Number(req.body[field]) : req.body[field];
    }
  }

  logActivity(org, {
    type: 'PROJECT_UPDATED',
    message: `Project ${project.name} was updated`,
    actorId: req.user?.userId,
    entityType: 'PROJECT',
    entityId: project.id,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: project });
});

app.patch('/api/v1/tasks/:id', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.UPDATE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const task = org.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Task not found' } });

  const validStatuses = Object.values(TaskStatus) as string[];
  const validPriorities = Object.values(TaskPriority) as string[];
  if (req.body.status !== undefined && !validStatuses.includes(req.body.status)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Unsupported task status' } });
  }
  if (req.body.priority !== undefined && !validPriorities.includes(req.body.priority)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Unsupported task priority' } });
  }
  if (req.body.assigneeId && !org.employees.some((e) => e.id === req.body.assigneeId)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assignee does not exist' } });
  }
  if (req.body.projectId && !org.projects.some((p) => p.id === req.body.projectId)) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_PROJECT', message: 'Project does not exist' } });
  }

  const fields = ['title', 'description', 'status', 'priority', 'assigneeId', 'estimatedHours', 'actualHours', 'dueDate', 'projectId'] as const;
  const target = task as any;
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      target[field] = field === 'estimatedHours' || field === 'actualHours' ? Number(req.body[field]) : req.body[field];
    }
  }

  logActivity(org, {
    type: 'TASK_UPDATED',
    message: `Task "${task.title}" updated to ${task.status}`,
    actorId: req.user?.userId,
    entityType: 'PROJECT',
    entityId: task.projectId,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: task });
});

app.delete('/api/v1/tasks/:id', requireAuth, requirePermission(ResourceModule.TASK, PermissionAction.DELETE), (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const task = org.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Task not found' } });

  org.tasks = org.tasks.filter((t) => t.id !== task.id);
  org.timeEntries = org.timeEntries.map((entry) => (entry.taskId === task.id ? { ...entry, taskId: undefined } : entry));
  logActivity(org, {
    type: 'TASK_DELETED',
    message: `Task "${task.title}" was deleted`,
    actorId: req.user?.userId,
    entityType: 'PROJECT',
    entityId: task.projectId,
  });
  persistTenantState(req.organizationId!);
  res.json({ success: true, data: { id: task.id } });
});

// 10b. Unified approvals inbox (HR + project work in one queue)
app.get('/api/v1/approvals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;

  const leaves = org.leaves
    .filter((l) => l.status === LeaveStatus.PENDING)
    .map((l) => {
      const employee = org.employees.find((e) => e.id === l.employeeId);
      return {
        id: l.id,
        kind: 'LEAVE' as const,
        title: `${employee ? `${employee.firstName} ${employee.lastName}` : 'Employee'} requested ${l.leaveType}`,
        detail: `${l.totalDays} day(s) · ${l.startDate} → ${l.endDate}`,
        requestedAt: l.startDate,
        amount: l.totalDays,
      };
    });

  const timesheets = org.timeEntries
    .filter((t) => !t.isApproved)
    .map((t) => {
      const employee = org.employees.find((e) => e.id === t.employeeId);
      const project = org.projects.find((p) => p.id === t.projectId);
      return {
        id: t.id,
        kind: 'TIMESHEET' as const,
        title: `${employee ? `${employee.firstName} ${employee.lastName}` : 'Employee'} logged ${t.hours}h`,
        detail: `${project?.name || 'Project'} · ${t.date}${t.description ? ` · ${t.description}` : ''}`,
        requestedAt: t.date,
        amount: t.hours,
      };
    });

  const reviews = org.tasks
    .filter((t) => t.status === TaskStatus.IN_REVIEW)
    .map((t) => {
      const project = org.projects.find((p) => p.id === t.projectId);
      return {
        id: t.id,
        kind: 'TASK_REVIEW' as const,
        title: t.title,
        detail: `${project?.name || 'Project'} · awaiting review`,
        requestedAt: t.dueDate || new Date().toISOString().split('T')[0],
        amount: 0,
      };
    });

  const items = [...leaves, ...timesheets, ...reviews].sort((a, b) => (a.requestedAt < b.requestedAt ? -1 : 1));
  res.json({ success: true, data: { items, counts: { leaves: leaves.length, timesheets: timesheets.length, reviews: reviews.length, total: items.length } } });
});

// 10c. Global search (permission scoped to the caller's organization)
app.get('/api/v1/search', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) return res.json({ success: true, data: [] });

  const matches: Array<{ id: string; type: string; title: string; subtitle: string; tab: string }> = [];

  for (const e of org.employees) {
    const haystack = `${e.employeeId} ${e.firstName} ${e.lastName} ${e.email} ${e.designation} ${(e.skills || []).join(' ')}`.toLowerCase();
    if (haystack.includes(q)) {
      matches.push({ id: e.id, type: 'Employee', title: `${e.firstName} ${e.lastName}`, subtitle: `${e.designation} · ${e.email}`, tab: 'employees' });
    }
  }
  for (const p of org.projects) {
    if (`${p.name} ${p.code} ${p.description || ''}`.toLowerCase().includes(q)) {
      matches.push({ id: p.id, type: 'Project', title: p.name, subtitle: `${p.code} · ${p.status}`, tab: 'projects' });
    }
  }
  for (const t of org.tasks) {
    if (`${t.title} ${t.description || ''}`.toLowerCase().includes(q)) {
      matches.push({ id: t.id, type: 'Task', title: t.title, subtitle: `${t.status} · ${t.priority}`, tab: 'kanban' });
    }
  }
  for (const d of org.departments) {
    if (`${d.name} ${d.code}`.toLowerCase().includes(q)) {
      matches.push({ id: d.id, type: 'Department', title: d.name, subtitle: d.code, tab: 'departments' });
    }
  }

  res.json({ success: true, data: matches.slice(0, 20) });
});

// 10d. Team workload derived from live task and timesheet data
app.get('/api/v1/workload', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const today = new Date().toISOString().split('T')[0];

  const workload = org.employees.map((employee) => {
    const activeTasks = org.tasks.filter((t) => t.assigneeId === employee.id && t.status !== TaskStatus.DONE);
    const overdue = activeTasks.filter((t) => t.dueDate && t.dueDate < today);
    const loggedHours = org.timeEntries
      .filter((t) => t.employeeId === employee.id)
      .reduce((sum, t) => sum + t.hours, 0);
    return {
      employeeId: employee.id,
      name: `${employee.firstName} ${employee.lastName}`,
      designation: employee.designation,
      departmentId: (employee as any).departmentId,
      activeTasks: activeTasks.length,
      overdueTasks: overdue.length,
      estimatedHours: activeTasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0),
      loggedHours,
      projects: new Set(activeTasks.map((t) => t.projectId)).size,
    };
  });

  res.json({ success: true, data: workload.sort((a, b) => b.activeTasks - a.activeTasks) });
});

app.get('/api/v1/activity', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: (org.activityLog || []).slice(0, 50) });
});

// 11. Notifications
app.get('/api/v1/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.notifications });
});

app.patch('/api/v1/notifications/mark-all-read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  org.notifications.forEach((n) => (n.read = true));
  persistTenantState(req.organizationId!);
  res.json({ success: true, message: 'All notifications marked as read' });
});

app.post('/api/v1/notifications/mark-all-read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  org.notifications.forEach((n) => (n.read = true));
  persistTenantState(req.organizationId!);
  res.json({ success: true, message: 'All notifications marked as read' });
});

// 12. Chat Messages
app.get('/api/v1/chat/messages', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  res.json({ success: true, data: org.chatMessages });
});

app.post('/api/v1/chat/messages', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const org = organizationsDb.get(req.organizationId!)!;
  const newMsg = {
    id: `msg-${Date.now()}`,
    channelId: req.body.channelId || 'general',
    senderName: req.body.senderName || (req.user ? `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || req.user.email || 'Anonymous' : 'Anonymous'),
    message: req.body.message || '',
    timestamp: new Date().toISOString(),
  };
  org.chatMessages.push(newMsg);
  persistTenantState(req.organizationId!);
  res.status(201).json({ success: true, data: newMsg });
});

// 13. AI Project Copilot (Provider-Agnostic with configurable parameters)
app.post('/api/v1/ai/generate-project-plan', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { projectDescription } = req.body;
  const apiKey = process.env.AI_API_KEY;

  if (!apiKey) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'AI_UNAVAILABLE',
        message: 'AI provider is not configured. Set AI_API_KEY (and optionally AI_BASE_URL, AI_MODEL) to enable genuine AI generation.',
      },
    });
  }

  const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          {
            role: 'system',
            content:
              'You are an enterprise workforce planning assistant. Respond ONLY with valid JSON containing: executiveSummary (string), recommendedPhases (array of {name, estimatedWeeks}), milestones (string array), riskMitigations (string array).',
          },
          { role: 'user', content: String(projectDescription || 'Enterprise strategic initiative') },
        ],
      }),
    });

    if (!upstream.ok) {
      const text = await upstream.text();
      return res.status(502).json({
        success: false,
        error: { code: 'AI_UPSTREAM_ERROR', message: `AI provider returned ${upstream.status}: ${text.slice(0, 200)}` },
      });
    }

    const json = (await upstream.json()) as any;
    const content = json?.choices?.[0]?.message?.content || '';
    let plan: any;
    try {
      plan = JSON.parse(content);
    } catch {
      plan = {
        executiveSummary: content || 'AI response received but could not be parsed as JSON.',
        recommendedPhases: [],
        milestones: [],
        riskMitigations: [],
      };
    }

    res.json({ success: true, data: plan });
  } catch (err: any) {
    res.status(502).json({
      success: false,
      error: { code: 'AI_REQUEST_FAILED', message: err?.message || 'AI request failed' },
    });
  }
});

export { app, server };

if (process.env.NODE_ENV !== 'test') {
  const PORT = Number(process.env.PORT) || 5000;

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`[Essenziat Workspace Server] Running on http://127.0.0.1:${PORT}`);
  });

  server.on('error', (err: any) => {
    if (err && err.code === 'EADDRINUSE') {
      console.warn(`[Essenziat Workspace Server] Port ${PORT} is already in use.`);
    } else {
      console.error('[Essenziat Workspace Server] Failed to start:', err);
    }
  });
}
