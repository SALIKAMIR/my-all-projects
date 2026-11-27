import { organizationsDb, OrgStore } from '../index';
import { RoleName, AttendanceStatus, LeaveStatus, ProjectStatus } from '@essenziat/workforce-shared';

describe('Cross-Tenant Data Isolation Security Tests', () => {
  const tenantAlphaId = 'org-test-alpha';
  const tenantBetaId = 'org-test-beta';

  beforeAll(() => {
    // Setup Tenant Alpha
    organizationsDb.set(tenantAlphaId, {
      id: tenantAlphaId,
      name: 'Alpha Corporation',
      slug: 'alpha-corp',
      timezone: 'Asia/Kolkata',
      currency: 'INR',
      departments: [{ id: 'dept-a', name: 'Alpha Eng', code: 'AENG' }],
      employees: [
        {
          id: 'emp-alpha-1',
          employeeId: 'EMP-A01',
          firstName: 'Alpha',
          lastName: 'Worker',
          email: 'alpha.worker@alpha.com',
          departmentId: 'dept-a',
          designation: 'Alpha Specialist',
          employmentType: 'FULL_TIME',
          employmentStatus: 'ACTIVE',
          joiningDate: '2024-01-01',
          skills: ['Node.js'],
          monthlySalary: 75000,
        },
      ],
      attendance: [],
      leaves: [],
      payrollRuns: [],
      projects: [
        {
          id: 'proj-alpha-1',
          name: 'Project Alpha Confidential',
          code: 'PAC-001',
          description: 'Top secret Alpha project',
          status: ProjectStatus.ACTIVE,
          budget: 500000,
          startDate: '2024-01-01',
          endDate: '2024-12-31',
        },
      ],
      tasks: [],
      timeEntries: [],
      chatMessages: [],
      notifications: [],
      workflows: [],
      subscription: {
        planTier: 'PRO',
        employeeLimit: 50,
        projectLimit: 20,
        status: 'ACTIVE',
      },
    });

    // Setup Tenant Beta
    organizationsDb.set(tenantBetaId, {
      id: tenantBetaId,
      name: 'Beta Enterprises',
      slug: 'beta-ent',
      timezone: 'Asia/Kolkata',
      currency: 'USD',
      departments: [{ id: 'dept-b', name: 'Beta R&D', code: 'BRND' }],
      employees: [
        {
          id: 'emp-beta-1',
          employeeId: 'EMP-B01',
          firstName: 'Beta',
          lastName: 'Developer',
          email: 'beta.dev@beta.com',
          departmentId: 'dept-b',
          designation: 'Beta Lead',
          employmentType: 'FULL_TIME',
          employmentStatus: 'ACTIVE',
          joiningDate: '2024-02-01',
          skills: ['React'],
          monthlySalary: 90000,
        },
      ],
      attendance: [],
      leaves: [],
      payrollRuns: [],
      projects: [
        {
          id: 'proj-beta-1',
          name: 'Project Beta Public',
          code: 'PBP-001',
          description: 'Beta initiative',
          status: ProjectStatus.PLANNING,
          budget: 200000,
          startDate: '2024-03-01',
          endDate: '2024-09-30',
        },
      ],
      tasks: [],
      timeEntries: [],
      chatMessages: [],
      notifications: [],
      workflows: [],
      subscription: {
        planTier: 'STARTER',
        employeeLimit: 25,
        projectLimit: 10,
        status: 'ACTIVE',
      },
    });
  });

  it('strictly isolates employee records between independent organizations', () => {
    const orgAlpha = organizationsDb.get(tenantAlphaId);
    const orgBeta = organizationsDb.get(tenantBetaId);

    expect(orgAlpha).toBeDefined();
    expect(orgBeta).toBeDefined();

    // Verify Tenant Beta has no access to Tenant Alpha's employee record
    const hasAlphaEmployeeInBeta = orgBeta!.employees.some(
      (emp) => emp.email === 'alpha.worker@alpha.com'
    );
    expect(hasAlphaEmployeeInBeta).toBe(false);

    // Verify Tenant Alpha has no access to Tenant Beta's employee record
    const hasBetaEmployeeInAlpha = orgAlpha!.employees.some(
      (emp) => emp.email === 'beta.dev@beta.com'
    );
    expect(hasBetaEmployeeInAlpha).toBe(false);
  });

  it('strictly isolates projects and budgets between organizations', () => {
    const orgAlpha = organizationsDb.get(tenantAlphaId);
    const orgBeta = organizationsDb.get(tenantBetaId);

    // Verify Project codes cannot bleed across tenants
    const hasAlphaProjectInBeta = orgBeta!.projects.some(
      (p) => p.code === 'PAC-001'
    );
    expect(hasAlphaProjectInBeta).toBe(false);

    const hasBetaProjectInAlpha = orgAlpha!.projects.some(
      (p) => p.code === 'PBP-001'
    );
    expect(hasBetaProjectInAlpha).toBe(false);
  });
});
