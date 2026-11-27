import { describe, expect, it } from 'vitest';
import { ENGINEERING_TABS, NAVIGATION } from './navigation';

describe('navigation structure', () => {
  const items = NAVIGATION.flatMap((group) => group.items);

  it('has no duplicate destinations', () => {
    const targets = items.map((item) => item.to);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it('has unique workspace labels and populated groups', () => {
    const labels = NAVIGATION.map((group) => group.label);
    expect(new Set(labels).size).toBe(labels.length);
    NAVIGATION.forEach((group) => expect(group.items.length).toBeGreaterThan(0));
  });

  it('keeps consolidated workspaces to a single entry', () => {
    const targets = items.map((item) => item.to);
    expect(targets.filter((target) => target === '/quality')).toHaveLength(1);
    expect(targets.filter((target) => target === '/finance')).toHaveLength(1);
    expect(targets.filter((target) => target === '/site')).toHaveLength(1);
    expect(targets.filter((target) => target === '/viewer')).toHaveLength(0);
    expect(targets.filter((target) => target === '/billing')).toHaveLength(0);
    expect(targets.filter((target) => target === '/safety')).toHaveLength(0);
  });

  it('keeps one Building Studio sidebar entry and exposes capabilities as studio tabs', () => {
    const engineeringGroup = NAVIGATION.find((group) =>
      group.items.some((item) => item.to === '/studio'),
    );
    // 3D Modeler, 2D Drafting and BIM Models are no longer separate sidebar
    // destinations; they are sections inside the studio.
    expect(engineeringGroup?.items.map((item) => item.to)).toEqual(['/studio']);
    expect(items.map((item) => item.to)).not.toContain('/drawings');
    expect(items.map((item) => item.to)).not.toContain('/engineering/model');
    expect(ENGINEERING_TABS.map((tab) => tab.to)).toEqual(
      expect.arrayContaining([
        '/studio',
        '/drawings',
        '/design',
        '/engineering/model',
        '/engineering/bim',
        '/engineering/quantities',
        '/engineering/library',
        '/engineering/revisions',
      ]),
    );
  });
});
