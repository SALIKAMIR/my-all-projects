import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPermission,
  permissionsForRole,
  canAssignRole,
  assignableRolesFor,
  isOwnerRole,
} from '../src/auth/rbac.js';

test('owner role has full restaurant permissions but not platform administration', () => {
  assert.equal(hasPermission('organization_owner', 'pos.operate'), true);
  assert.equal(hasPermission('organization_owner', 'finance.manage'), true);
  assert.equal(hasPermission('organization_owner', 'settings.manage'), true);
  assert.equal(hasPermission('organization_owner', 'staff.manage'), true);
  assert.equal(hasPermission('organization_owner', 'platform.manage'), false);
  assert.equal(isOwnerRole('organization_owner'), true);
});

test('cashier can operate the POS but cannot administer staff, finance or settings', () => {
  assert.equal(hasPermission('cashier', 'pos.operate'), true);
  assert.equal(hasPermission('cashier', 'orders.manage'), true);
  assert.equal(hasPermission('cashier', 'staff.manage'), false);
  assert.equal(hasPermission('cashier', 'finance.manage'), false);
  assert.equal(hasPermission('cashier', 'reports.view'), false);
  assert.equal(hasPermission('cashier', 'settings.manage'), false);
});

test('kitchen staff are limited to kitchen/order operations', () => {
  assert.equal(hasPermission('kitchen_staff', 'kitchen.operate'), true);
  assert.equal(hasPermission('kitchen_staff', 'pos.operate'), false);
  assert.equal(hasPermission('kitchen_staff', 'finance.manage'), false);
  assert.equal(hasPermission('kitchen_staff', 'staff.manage'), false);
});

test('unknown and empty roles have no permissions', () => {
  assert.deepEqual(permissionsForRole(null), []);
  assert.deepEqual(permissionsForRole('made_up_role'), []);
  assert.equal(hasPermission('made_up_role', 'orders.manage'), false);
});

test('role assignment prevents privilege escalation', () => {
  // Owners may create managers and staff.
  assert.equal(canAssignRole('organization_owner', 'restaurant_manager'), true);
  assert.equal(canAssignRole('organization_owner', 'cashier'), true);

  // Managers may create operational staff, but not owners or other managers.
  assert.equal(canAssignRole('restaurant_manager', 'cashier'), true);
  assert.equal(canAssignRole('restaurant_manager', 'organization_owner'), false);
  assert.equal(canAssignRole('restaurant_manager', 'restaurant_manager'), false);

  // Staff cannot create accounts at all, and platform roles are never assignable.
  assert.equal(canAssignRole('cashier', 'cashier'), false);
  assert.equal(canAssignRole('organization_owner', 'platform_super_admin'), false);
  assert.equal(canAssignRole(null, 'cashier'), false);
});

test('assignable role list is scoped to the actor', () => {
  const ownerRoles = assignableRolesFor('organization_owner');
  assert.ok(ownerRoles.includes('cashier'));
  assert.ok(ownerRoles.includes('restaurant_manager'));
  assert.ok(!ownerRoles.includes('platform_super_admin'));

  const managerRoles = assignableRolesFor('restaurant_manager');
  assert.ok(managerRoles.includes('waiter'));
  assert.ok(!managerRoles.includes('organization_owner'));

  assert.deepEqual(assignableRolesFor('kitchen_staff'), []);
});
