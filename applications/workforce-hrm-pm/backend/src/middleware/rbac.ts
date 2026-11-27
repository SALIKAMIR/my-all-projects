import { RoleName, ResourceModule, PermissionAction } from '@essenziat/workforce-shared';

export const PERMISSION_MATRIX: Record<RoleName, Record<ResourceModule, PermissionAction[]>> = {
  [RoleName.ORGANIZATION_OWNER]: {
    [ResourceModule.ORGANIZATION]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE, PermissionAction.CONFIGURE
    ],
    [ResourceModule.EMPLOYEE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.DEPARTMENT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.ATTENDANCE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.LEAVE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.PAYROLL]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE,
      PermissionAction.CONFIGURE
    ],
    [ResourceModule.RECRUITMENT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.PERFORMANCE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.MANAGE
    ],
    [ResourceModule.ASSET]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.ASSIGN, PermissionAction.MANAGE
    ],
    [ResourceModule.PROJECT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE, PermissionAction.EXPORT
    ],
    [ResourceModule.TASK]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.ASSIGN, PermissionAction.MANAGE
    ],
    [ResourceModule.SPRINT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.TIMESHEET]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.BUDGET]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.MANAGE
    ],
    [ResourceModule.DOCUMENT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.CHAT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.AUTOMATION]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE, PermissionAction.CONFIGURE
    ],
    [ResourceModule.BILLING]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.MANAGE, PermissionAction.CONFIGURE
    ],
  },

  [RoleName.HR_MANAGER]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.DEPARTMENT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.ATTENDANCE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.LEAVE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.PAYROLL]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT
    ],
    [ResourceModule.RECRUITMENT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.PERFORMANCE]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.MANAGE
    ],
    [ResourceModule.ASSET]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.ASSIGN
    ],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ],
    [ResourceModule.SPRINT]: [PermissionAction.READ],
    [ResourceModule.TIMESHEET]: [PermissionAction.READ],
    [ResourceModule.BUDGET]: [],
    [ResourceModule.DOCUMENT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [PermissionAction.READ],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.PROJECT_MANAGER]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [PermissionAction.READ],
    [ResourceModule.DEPARTMENT]: [PermissionAction.READ],
    [ResourceModule.ATTENDANCE]: [PermissionAction.READ],
    [ResourceModule.LEAVE]: [PermissionAction.READ],
    [ResourceModule.PAYROLL]: [],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.ASSET]: [PermissionAction.READ],
    [ResourceModule.PROJECT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.TASK]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.ASSIGN, PermissionAction.MANAGE
    ],
    [ResourceModule.SPRINT]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.DELETE, PermissionAction.MANAGE
    ],
    [ResourceModule.TIMESHEET]: [
      PermissionAction.READ, PermissionAction.APPROVE, PermissionAction.EXPORT
    ],
    [ResourceModule.BUDGET]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.DOCUMENT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [PermissionAction.READ],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.DEPARTMENT_HEAD]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.DEPARTMENT]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.ATTENDANCE]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.LEAVE]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.PAYROLL]: [PermissionAction.READ],
    [ResourceModule.RECRUITMENT]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.PERFORMANCE]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.ASSET]: [PermissionAction.READ],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ],
    [ResourceModule.SPRINT]: [PermissionAction.READ],
    [ResourceModule.TIMESHEET]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.BUDGET]: [PermissionAction.READ],
    [ResourceModule.DOCUMENT]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.TEAM_LEAD]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [PermissionAction.READ],
    [ResourceModule.DEPARTMENT]: [PermissionAction.READ],
    [ResourceModule.ATTENDANCE]: [PermissionAction.READ],
    [ResourceModule.LEAVE]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.PAYROLL]: [],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.ASSET]: [PermissionAction.READ],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.ASSIGN
    ],
    [ResourceModule.SPRINT]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.TIMESHEET]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.BUDGET]: [],
    [ResourceModule.DOCUMENT]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.FINANCE_MANAGER]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [PermissionAction.READ],
    [ResourceModule.DEPARTMENT]: [PermissionAction.READ],
    [ResourceModule.ATTENDANCE]: [PermissionAction.READ],
    [ResourceModule.LEAVE]: [PermissionAction.READ],
    [ResourceModule.PAYROLL]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.EXPORT, PermissionAction.MANAGE
    ],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [],
    [ResourceModule.ASSET]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ],
    [ResourceModule.SPRINT]: [],
    [ResourceModule.TIMESHEET]: [PermissionAction.READ, PermissionAction.EXPORT],
    [ResourceModule.BUDGET]: [
      PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE,
      PermissionAction.APPROVE, PermissionAction.MANAGE
    ],
    [ResourceModule.DOCUMENT]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [PermissionAction.READ, PermissionAction.UPDATE],
  },

  [RoleName.EMPLOYEE]: {
    [ResourceModule.ORGANIZATION]: [PermissionAction.READ],
    [ResourceModule.EMPLOYEE]: [PermissionAction.READ],
    [ResourceModule.DEPARTMENT]: [PermissionAction.READ],
    [ResourceModule.ATTENDANCE]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.LEAVE]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.PAYROLL]: [PermissionAction.READ],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.ASSET]: [PermissionAction.READ],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.SPRINT]: [PermissionAction.READ],
    [ResourceModule.TIMESHEET]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.BUDGET]: [],
    [ResourceModule.DOCUMENT]: [PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ, PermissionAction.UPDATE],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.CLIENT]: {
    [ResourceModule.ORGANIZATION]: [],
    [ResourceModule.EMPLOYEE]: [],
    [ResourceModule.DEPARTMENT]: [],
    [ResourceModule.ATTENDANCE]: [],
    [ResourceModule.LEAVE]: [],
    [ResourceModule.PAYROLL]: [],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [],
    [ResourceModule.ASSET]: [],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ, PermissionAction.APPROVE],
    [ResourceModule.SPRINT]: [],
    [ResourceModule.TIMESHEET]: [],
    [ResourceModule.BUDGET]: [],
    [ResourceModule.DOCUMENT]: [PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.CREATE, PermissionAction.READ],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [],
  },

  [RoleName.GUEST]: {
    [ResourceModule.ORGANIZATION]: [],
    [ResourceModule.EMPLOYEE]: [],
    [ResourceModule.DEPARTMENT]: [],
    [ResourceModule.ATTENDANCE]: [],
    [ResourceModule.LEAVE]: [],
    [ResourceModule.PAYROLL]: [],
    [ResourceModule.RECRUITMENT]: [],
    [ResourceModule.PERFORMANCE]: [],
    [ResourceModule.ASSET]: [],
    [ResourceModule.PROJECT]: [PermissionAction.READ],
    [ResourceModule.TASK]: [PermissionAction.READ],
    [ResourceModule.SPRINT]: [],
    [ResourceModule.TIMESHEET]: [],
    [ResourceModule.BUDGET]: [],
    [ResourceModule.DOCUMENT]: [PermissionAction.READ],
    [ResourceModule.CHAT]: [PermissionAction.READ],
    [ResourceModule.AUTOMATION]: [],
    [ResourceModule.BILLING]: [],
  },
};

export function hasPermission(role: RoleName, module: ResourceModule, action: PermissionAction): boolean {
  const permissions = PERMISSION_MATRIX[role]?.[module] || [];
  return permissions.includes(action);
}
