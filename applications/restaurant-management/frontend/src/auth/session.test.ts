import { describe, expect, it } from 'vitest';
import { hasUiPermission, resolveRoute, type AuthUser } from './session';

const user: AuthUser = {
  id: 'user-1',
  tenantId: 'tenant-1',
  organizationId: 'org-1',
  branchId: null,
  email: 'owner@example.test',
  fullName: 'Owner',
  roleSlug: 'organization_owner',
  status: 'active',
  permissions: ['pos.operate', 'staff.manage'],
};

describe('resolveRoute', () => {
  it('waits while the session is being restored', () => {
    expect(resolveRoute({ status: 'loading' }, '/')).toEqual({ kind: 'loading' });
    expect(resolveRoute({ status: 'loading' }, '/login')).toEqual({ kind: 'loading' });
  });

  it('redirects anonymous users to the login screen', () => {
    expect(resolveRoute({ status: 'anonymous' }, '/')).toEqual({ kind: 'redirect', to: '/login' });
    expect(resolveRoute({ status: 'anonymous' }, '/orders')).toEqual({ kind: 'redirect', to: '/login' });
    expect(resolveRoute({ status: 'anonymous' }, '/login')).toEqual({ kind: 'login' });
  });

  it('sends authenticated users away from login and into the app', () => {
    expect(resolveRoute({ status: 'authenticated', user }, '/login')).toEqual({ kind: 'redirect', to: '/' });
    expect(resolveRoute({ status: 'authenticated', user }, '/')).toEqual({ kind: 'app' });
    expect(resolveRoute({ status: 'authenticated', user }, '/pos?tab=menu')).toEqual({ kind: 'app' });
  });
});

describe('hasUiPermission', () => {
  it('only grants permissions to authenticated users', () => {
    expect(hasUiPermission({ status: 'authenticated', user }, 'pos.operate')).toBe(true);
    expect(hasUiPermission({ status: 'authenticated', user }, 'finance.manage')).toBe(false);
    expect(hasUiPermission({ status: 'anonymous' }, 'pos.operate')).toBe(false);
    expect(hasUiPermission({ status: 'loading' }, 'pos.operate')).toBe(false);
  });
});
