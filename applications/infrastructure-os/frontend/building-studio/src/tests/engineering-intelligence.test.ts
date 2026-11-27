import { describe, expect, it } from 'vitest';
import type { SceneObject } from '../modeler/scene-model';
import { boxMesh, v3 } from '../modeler/mesh-core';
import {
  emptyEngineeringIntelligence,
  computeEarthwork,
  interpolateAlignment,
  costSummary,
  activityDurationDays,
  validateEngineering,
  buildProjectReport,
} from '../modeler/engineering-intelligence';

function object(id: string): SceneObject {
  return { id, name: id, mesh: boxMesh(1), position: v3(), rotation: v3(), scale: v3(1, 1, 1), color: '#888', visible: true, modifiers: [] };
}

describe('engineering intelligence', () => {
  it('interpolates alignment by station', () => {
    const pts = [
      { stationM: 0, x: 0, y: 0, z: 0 },
      { stationM: 10, x: 10, y: 0, z: 1 },
    ];
    const p = interpolateAlignment(pts, 5);
    expect(p).not.toBeNull();
    expect(p!.x).toBeCloseTo(5, 6);
    expect(p!.z).toBeCloseTo(0.5, 6);
  });

  it('returns null for empty alignment', () => {
    expect(interpolateAlignment([], 5)).toBeNull();
  });

  it('computes earthwork cut/fill with stated limitations', () => {
    const existing = { id: 'e', name: 'existing', kind: 'existing' as const, points: [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }], method: 'survey' };
    const proposed = { id: 'p', name: 'proposed', kind: 'proposed' as const, points: [{ x: 0, y: 0, z: 2 }, { x: 10, y: 0, z: 2 }, { x: 0, y: 10, z: 2 }], method: 'design' };
    const r = computeEarthwork(existing, proposed, 1);
    expect(r.fillM3).toBeGreaterThan(0);
    expect(r.cutM3).toBe(0);
    expect(r.limitations.length).toBeGreaterThan(0);
    expect(r.cellCount).toBeGreaterThan(0);
  });

  it('returns zero with insufficient points', () => {
    const r = computeEarthwork({ id: 'e', name: 'e', kind: 'existing', points: [{ x: 0, y: 0, z: 0 }], method: 'x' }, null, 1);
    expect(r.cutM3).toBe(0);
    expect(r.fillM3).toBe(0);
    expect(r.limitations.some((l) => l.includes('Insufficient'))).toBe(true);
  });

  it('summarizes costs and counts unavailable', () => {
    const cs = costSummary([
      { id: '1', label: 'a', category: 'mat', quantity: 2, unit: 'nr', rate: 10, total: 20, status: 'manual', source: 'x', objectId: null, activityId: null },
      { id: '2', label: 'b', category: 'mat', quantity: 1, unit: 'nr', rate: null, total: null, status: 'unavailable', source: 'x', objectId: null, activityId: null },
    ]);
    expect(cs.total).toBe(20);
    expect(cs.unavailable).toBe(1);
  });

  it('computes activity duration', () => {
    expect(activityDurationDays({ id: 'a', name: 'a', start: '2026-01-01', end: '2026-01-11', status: 'not_started', dependencyIds: [], objectIds: [], phase: '', notes: '' })).toBe(10);
  });

  it('validates references and dates', () => {
    const data = emptyEngineeringIntelligence();
    data.activities = [{ id: 'a1', name: '', start: '2026-01-10', end: '2026-01-01', status: 'not_started', dependencyIds: ['missing'], objectIds: ['nope'], phase: '', notes: '' }];
    data.costs = [{ id: 'c1', label: 'c', category: 'x', quantity: -1, unit: 'nr', rate: -2, total: null, status: 'manual', source: 'x', objectId: 'nope', activityId: null }];
    const issues = validateEngineering(data, [object('o1')]);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('builds a report without invented results', () => {
    const data = emptyEngineeringIntelligence();
    const report = buildProjectReport(data, [object('o1')]);
    expect(report).toContain('ESSENZIAT Engineering Intelligence Report');
    expect(report).toContain('Objects in model: 1');
  });
});
