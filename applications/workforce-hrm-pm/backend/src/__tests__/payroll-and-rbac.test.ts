import { calculateIndianPayroll } from '../services/payroll.service';
import { hasPermission } from '../middleware/rbac';
import { RoleName, ResourceModule, PermissionAction } from '@essenziat/workforce-shared';

describe('Indian Statutory Payroll Engine Unit Tests', () => {
  it('correctly calculates basic, HRA, and PF for standard monthly gross of 50,000 INR', () => {
    const gross = 50000;
    const result = calculateIndianPayroll(gross);

    expect(result.grossMonthly).toBe(50000);
    expect(result.basic).toBe(25000); // 50%
    expect(result.hra).toBe(10000); // 40% of Basic
    expect(result.specialAllowance).toBe(15000); // 50000 - (25000 + 10000)

    // PF on wage cap 15000 => 12% = 1800
    expect(result.pfEmployee).toBe(1800);
    // ESI should be 0 because gross > 21,000
    expect(result.esiEmployee).toBe(0);
    expect(result.professionalTax).toBe(200);
    expect(result.netTakeHomeMonthly).toBeLessThan(gross);
  });

  it('correctly calculates ESI when gross is under threshold (e.g. 18,000 INR)', () => {
    const gross = 18000;
    const result = calculateIndianPayroll(gross);

    expect(result.grossMonthly).toBe(18000);
    // ESI at 0.75% of 18000 = 135
    expect(result.esiEmployee).toBe(135);
    // ESI Employer at 3.25% of 18000 = 585
    expect(result.esiEmployer).toBe(585);
  });
});

describe('RBAC & Multi-Tenancy Permission Matrix Unit Tests', () => {
  it('allows Organization Owner full administrative access', () => {
    expect(hasPermission(RoleName.ORGANIZATION_OWNER, ResourceModule.PAYROLL, PermissionAction.MANAGE)).toBe(true);
    expect(hasPermission(RoleName.ORGANIZATION_OWNER, ResourceModule.EMPLOYEE, PermissionAction.DELETE)).toBe(true);
    expect(hasPermission(RoleName.ORGANIZATION_OWNER, ResourceModule.BILLING, PermissionAction.CONFIGURE)).toBe(true);
  });

  it('restricts Project Manager from managing payroll and billing', () => {
    expect(hasPermission(RoleName.PROJECT_MANAGER, ResourceModule.PAYROLL, PermissionAction.MANAGE)).toBe(false);
    expect(hasPermission(RoleName.PROJECT_MANAGER, ResourceModule.BILLING, PermissionAction.CONFIGURE)).toBe(false);
    expect(hasPermission(RoleName.PROJECT_MANAGER, ResourceModule.TASK, PermissionAction.MANAGE)).toBe(true);
  });

  it('strictly isolates Client role to view only shared projects and deliverables', () => {
    expect(hasPermission(RoleName.CLIENT, ResourceModule.EMPLOYEE, PermissionAction.READ)).toBe(false);
    expect(hasPermission(RoleName.CLIENT, ResourceModule.PAYROLL, PermissionAction.READ)).toBe(false);
    expect(hasPermission(RoleName.CLIENT, ResourceModule.PROJECT, PermissionAction.READ)).toBe(true);
  });
});
