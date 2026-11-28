import { describe, expect, it } from 'vitest';
import { navPathsForRole, roleLabel } from './navigation';

describe('role-aware navigation', () => {
  it('shows the full navigation to owners', () => {
    const paths = navPathsForRole('organization_owner');
    expect(paths).toContain('/pos');
    expect(paths).toContain('/staff');
    expect(paths).toContain('/organizations');
    expect(paths).toContain('/settings');
  });

  it('hides organization administration from managers', () => {
    const paths = navPathsForRole('restaurant_manager');
    expect(paths).toContain('/staff');
    expect(paths).toContain('/reports');
    expect(paths).not.toContain('/organizations');
  });

  it('limits cashiers and kitchen staff to their operational screens', () => {
    expect(navPathsForRole('cashier')).toContain('/pos');
    expect(navPathsForRole('cashier')).not.toContain('/staff');

    expect(navPathsForRole('kitchen_staff')).toContain('/kitchen');
    expect(navPathsForRole('kitchen_staff')).not.toContain('/pos');
    expect(navPathsForRole('kitchen_staff')).not.toContain('/reports');
  });

  it('degrades safely for unknown roles', () => {
    expect(navPathsForRole(null)).toEqual(['/']);
    expect(navPathsForRole('unknown_role')).not.toContain('/staff');
  });
});

describe('roleLabel', () => {
  it('formats role slugs for display', () => {
    expect(roleLabel('organization_owner')).toBe('Organization Owner');
    expect(roleLabel('kitchen_staff')).toBe('Kitchen Staff');
    expect(roleLabel(null)).toBe('Staff');
  });
});
