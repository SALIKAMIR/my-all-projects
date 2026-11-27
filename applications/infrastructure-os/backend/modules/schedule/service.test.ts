import { describe, expect, it } from 'vitest';
import {
  criticalPathIds,
  durationFromDates,
  findCycle,
  isValidRange,
  recalculateSchedule,
  type DependencyInput,
  type TaskDates,
} from './service.js';

const task = (id: string, startDate: string, endDate: string): TaskDates => ({ id, startDate, endDate });
const fs = (predecessorId: string, successorId: string, lagDays = 0): DependencyInput => ({
  predecessorId,
  successorId,
  type: 'FS',
  lagDays,
});

describe('schedule service', () => {
  it('computes inclusive durations', () => {
    expect(durationFromDates('2026-01-01', '2026-01-01')).toBe(1);
    expect(durationFromDates('2026-01-01', '2026-01-05')).toBe(5);
  });

  it('rejects ranges that end before they start', () => {
    expect(isValidRange('2026-02-01', '2026-01-01')).toBe(false);
    expect(isValidRange('2026-01-01', '2026-02-01')).toBe(true);
  });

  it('pushes a successor after a finish-to-start predecessor', () => {
    const tasks = [task('a', '2026-01-01', '2026-01-05'), task('b', '2026-01-03', '2026-01-04')];
    const result = recalculateSchedule(tasks, [fs('a', 'b')]);
    expect(result.tasks.b.startDate).toBe('2026-01-06');
    expect(result.tasks.b.endDate).toBe('2026-01-07');
    expect(result.changed).toContain('b');
  });

  it('honours lag and leaves already-valid successors untouched', () => {
    const tasks = [task('a', '2026-01-01', '2026-01-05'), task('b', '2026-01-10', '2026-01-11')];
    const result = recalculateSchedule(tasks, [fs('a', 'b', 2)]);
    expect(result.tasks.b.startDate).toBe('2026-01-10');
    expect(result.changed).not.toContain('b');
  });

  it('supports start-to-start constraints', () => {
    const tasks = [task('a', '2026-03-01', '2026-03-10'), task('b', '2026-03-02', '2026-03-04')];
    const result = recalculateSchedule(tasks, [
      { predecessorId: 'a', successorId: 'b', type: 'SS', lagDays: 2 },
    ]);
    expect(result.tasks.b.startDate).toBe('2026-03-03');
  });

  it('detects dependency cycles before recalculating', () => {
    const tasks = [task('a', '2026-01-01', '2026-01-02'), task('b', '2026-01-03', '2026-01-04')];
    const dependencies = [fs('a', 'b'), fs('b', 'a')];
    expect(findCycle(['a', 'b'], dependencies)).not.toBeNull();
    expect(() => recalculateSchedule(tasks, dependencies)).toThrow(/cycle/i);
  });

  it('returns a critical path that starts from the latest finish', () => {
    const tasks = [task('a', '2026-01-01', '2026-01-05'), task('b', '2026-01-06', '2026-01-10')];
    const ids = criticalPathIds(tasks, [fs('a', 'b')], '2026-01-10');
    expect(ids).toContain('b');
  });
});
