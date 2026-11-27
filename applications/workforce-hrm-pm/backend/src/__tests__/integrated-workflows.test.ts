import http from 'http';
import { AddressInfo } from 'net';
import { app, organizationsDb, usersDb, OrgStore } from '../index';
import { generateToken } from '../middleware/auth';
import { RoleName, LeaveStatus, TaskStatus, ProjectStatus } from '@essenziat/workforce-shared';

describe('Integrated HRMS + project workflow', () => {
  const orgId = 'org-flow-test';
  const userId = 'usr-flow-test';

  let baseUrl = '';
  let testServer: http.Server;
  let token = '';

  const api = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${baseUrl}/api/v1${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, body };
  };

  beforeAll(async () => {
    const org: OrgStore = {
      id: orgId,
      name: 'Flow Test Corp',
      slug: 'flow-test',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      departments: [{ id: 'dept-flow', name: 'Flow Engineering', code: 'FLOW' }],
      employees: [],
      attendance: [],
      leaves: [],
      payrollRuns: [],
      projects: [],
      tasks: [],
      timeEntries: [],
      chatMessages: [],
      notifications: [],
      workflows: [],
      activityLog: [],
      subscription: { planTier: 'ENTERPRISE', employeeLimit: 250, projectLimit: 100, status: 'ACTIVE' },
    };

    organizationsDb.set(orgId, org);
    usersDb.push({
      id: userId,
      email: 'flow.owner@flow.test',
      passwordHash: 'not-used-in-this-test',
      fullName: 'Flow Owner',
      organizationId: orgId,
      role: RoleName.ORGANIZATION_OWNER,
    });

    token = generateToken({
      userId,
      email: 'flow.owner@flow.test',
      organizationId: orgId,
      role: RoleName.ORGANIZATION_OWNER,
      permissions: ['*'],
      firstName: 'Flow',
      lastName: 'Owner',
    });

    testServer = http.createServer(app);
    await new Promise<void>((resolve) => testServer.listen(0, '127.0.0.1', resolve));
    const address = testServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    organizationsDb.delete(orgId);
    const index = usersDb.findIndex((u) => u.id === userId);
    if (index >= 0) usersDb.splice(index, 1);
    await new Promise<void>((resolve) => testServer.close(() => resolve()));
  });

  it('rejects unauthenticated access', async () => {
    const saved = token;
    token = '';
    const res = await api('/employees');
    token = saved;
    expect(res.status).toBe(401);
  });

  it('runs an employee → leave → approval workflow end to end', async () => {
    const created = await api('/employees', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Flow',
        lastName: 'Tester',
        email: 'flow.tester@flow.test',
        designation: 'Engineer',
        departmentId: 'dept-flow',
        monthlySalary: 80000,
      }),
    });
    expect(created.status).toBe(201);
    const employeeId = created.body.data.id;

    const invalidDept = await api(`/employees/${employeeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ departmentId: 'dept-does-not-exist' }),
    });
    expect(invalidDept.status).toBe(400);

    const updated = await api(`/employees/${employeeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ designation: 'Senior Engineer' }),
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.designation).toBe('Senior Engineer');

    const leave = await api('/leaves', {
      method: 'POST',
      body: JSON.stringify({
        employeeId,
        leaveType: 'CASUAL',
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        reason: 'Family event',
      }),
    });
    expect(leave.status).toBe(201);
    const leaveId = leave.body.data.id;

    const approvals = await api('/approvals');
    expect(approvals.status).toBe(200);
    expect(approvals.body.data.items.some((i: any) => i.id === leaveId && i.kind === 'LEAVE')).toBe(true);

    const approved = await api(`/leaves/${leaveId}/approve`, { method: 'PATCH' });
    expect(approved.status).toBe(200);

    const afterApproval = await api('/approvals');
    expect(afterApproval.body.data.items.some((i: any) => i.id === leaveId)).toBe(false);

    const leaveRecord = organizationsDb.get(orgId)!.leaves.find((l) => l.id === leaveId);
    expect(leaveRecord?.status).toBe(LeaveStatus.APPROVED);
  });

  it('persists project, task status and timesheet approval', async () => {
    const project = await api('/projects', {
      method: 'POST',
      body: JSON.stringify({ name: 'Flow Rollout', code: 'FLOW-001', budget: 250000 }),
    });
    expect(project.status).toBe(201);
    const projectId = project.body.data.id;

    const task = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title: 'Ship flow test', projectId, priority: 'HIGH', estimatedHours: 6 }),
    });
    expect(task.status).toBe(201);
    const taskId = task.body.data.id;

    const badStatus = await api(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'NOT_A_STATUS' }),
    });
    expect(badStatus.status).toBe(400);

    const moved = await api(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: TaskStatus.IN_REVIEW }),
    });
    expect(moved.status).toBe(200);
    expect(moved.body.data.status).toBe(TaskStatus.IN_REVIEW);

    const detail = await api(`/projects/${projectId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.tasks).toHaveLength(1);
    expect(detail.body.data.activity.length).toBeGreaterThan(0);

    const patched = await api(`/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: ProjectStatus.COMPLETED }),
    });
    expect(patched.status).toBe(200);
    expect(patched.body.data.status).toBe(ProjectStatus.COMPLETED);

    const entry = await api('/timesheets', {
      method: 'POST',
      body: JSON.stringify({ projectId, taskId, hours: 3, description: 'Flow verification' }),
    });
    expect(entry.status).toBe(201);
    const entryId = entry.body.data.id;

    const entryApproved = await api(`/timesheets/${entryId}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ isApproved: true }),
    });
    expect(entryApproved.status).toBe(200);
    expect(entryApproved.body.data.isApproved).toBe(true);

    const deleted = await api(`/tasks/${taskId}`, { method: 'DELETE' });
    expect(deleted.status).toBe(200);

    const afterDelete = await api(`/projects/${projectId}`);
    expect(afterDelete.body.data.tasks).toHaveLength(0);
  });

  it('scopes global search to the caller organization', async () => {
    const res = await api('/search?q=Flow');
    expect(res.status).toBe(200);
    expect(res.body.data.every((item: any) => item.type !== 'Employee' || item.subtitle.includes('flow.test'))).toBe(true);
  });
});
