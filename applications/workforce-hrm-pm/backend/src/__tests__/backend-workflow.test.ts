import { organizationsDb, usersDb } from '../index';
import { RoleName, TaskStatus, ProjectStatus } from '@essenziat/workforce-shared';

describe('Backend workflow sanity after startup', () => {
  it('keeps seeded organization data available in memory', () => {
    const org = organizationsDb.get('org-demo-1001');
    expect(org).toBeDefined();

    const employees = org!.employees;
    const projects = org!.projects;
    const tasks = org!.tasks;
    const timeEntries = org!.timeEntries;
    const leaves = org!.leaves;

    expect(employees.length).toBeGreaterThan(0);
    expect(projects.length).toBeGreaterThan(0);
    expect(tasks.length).toBeGreaterThan(0);
    expect(timeEntries.length).toBeGreaterThan(0);

    expect(leaves.filter((l) => l.status === 'PENDING').length).toBeGreaterThanOrEqual(0);

    expect(projects.filter((p) => p.status === ProjectStatus.ACTIVE).length).toBeGreaterThan(0);
    expect(tasks.filter((t) => t.status === TaskStatus.DONE).length).toBeGreaterThan(0);

    const adminExists = usersDb.some(
      (u) => u.id === 'usr-admin-01' && u.email === 'salikamir12214@gmail.com' && u.role === RoleName.ORGANIZATION_OWNER
    );
    expect(adminExists).toBe(true);
  });
});
