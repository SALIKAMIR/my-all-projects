export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface TaskDates {
  id: string;
  startDate: string;
  endDate: string;
}

export interface DependencyInput {
  predecessorId: string;
  successorId: string;
  type: DependencyType;
  lagDays: number;
}

const DAY_MS = 86_400_000;

export function toDate(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  return toIso(new Date(toDate(value).getTime() + days * DAY_MS));
}

export function diffDays(start: string, end: string): number {
  return Math.round((toDate(end).getTime() - toDate(start).getTime()) / DAY_MS);
}

export function durationFromDates(start: string, end: string): number {
  return Math.max(1, diffDays(start, end) + 1);
}

export function isValidRange(start: string, end: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && diffDays(start, end) >= 0;
}

/** Returns a dependency cycle path if one exists, otherwise null. */
export function findCycle(taskIds: string[], dependencies: DependencyInput[]): string[] | null {
  const adjacency = new Map<string, string[]>();
  taskIds.forEach((id) => adjacency.set(id, []));
  dependencies.forEach((dep) => {
    if (!adjacency.has(dep.predecessorId) || !adjacency.has(dep.successorId)) return;
    adjacency.get(dep.predecessorId)!.push(dep.successorId);
  });

  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const visit = (node: string): string[] | null => {
    state.set(node, 1);
    stack.push(node);
    for (const next of adjacency.get(node) ?? []) {
      const status = state.get(next) ?? 0;
      if (status === 1) {
        const index = stack.indexOf(next);
        return [...stack.slice(index), next];
      }
      if (status === 0) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    state.set(node, 2);
    return null;
  };

  for (const id of taskIds) {
    if ((state.get(id) ?? 0) === 0) {
      const found = visit(id);
      if (found) return found;
    }
  }
  return null;
}

export function topologicalOrder(taskIds: string[], dependencies: DependencyInput[]): string[] {
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  taskIds.forEach((id) => {
    indegree.set(id, 0);
    adjacency.set(id, []);
  });
  dependencies.forEach((dep) => {
    if (!indegree.has(dep.predecessorId) || !indegree.has(dep.successorId)) return;
    adjacency.get(dep.predecessorId)!.push(dep.successorId);
    indegree.set(dep.successorId, (indegree.get(dep.successorId) ?? 0) + 1);
  });

  const queue = taskIds.filter((id) => (indegree.get(id) ?? 0) === 0);
  const order: string[] = [];
  while (queue.length) {
    const node = queue.shift()!;
    order.push(node);
    for (const next of adjacency.get(node) ?? []) {
      indegree.set(next, (indegree.get(next) ?? 1) - 1);
      if ((indegree.get(next) ?? 0) === 0) queue.push(next);
    }
  }
  return order;
}

export interface ScheduleResult {
  tasks: Record<string, { startDate: string; endDate: string }>;
  changed: string[];
}

/**
 * Propagates date constraints through the dependency network. Durations are
 * preserved; successors move to satisfy every incoming constraint.
 */
export function recalculateSchedule(tasks: TaskDates[], dependencies: DependencyInput[]): ScheduleResult {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const cycle = findCycle([...byId.keys()], dependencies);
  if (cycle) {
    throw new Error(`Dependency cycle detected: ${cycle.join(' → ')}`);
  }

  const order = topologicalOrder([...byId.keys()], dependencies);
  const incoming = new Map<string, DependencyInput[]>();
  dependencies.forEach((dep) => {
    if (!incoming.has(dep.successorId)) incoming.set(dep.successorId, []);
    incoming.get(dep.successorId)!.push(dep);
  });

  const result: Record<string, { startDate: string; endDate: string }> = {};
  const changed: string[] = [];

  for (const id of order) {
    const task = byId.get(id);
    if (!task) continue;
    const duration = durationFromDates(task.startDate, task.endDate);
    let start = task.startDate;

    for (const dep of incoming.get(id) ?? []) {
      const pred = result[dep.predecessorId];
      if (!pred) continue;
      let constraint: string;
      switch (dep.type) {
        case 'SS':
          constraint = addDays(pred.startDate, dep.lagDays);
          break;
        case 'FF':
          constraint = addDays(pred.endDate, dep.lagDays - duration + 1);
          break;
        case 'SF':
          constraint = addDays(pred.startDate, dep.lagDays - duration + 1);
          break;
        case 'FS':
        default:
          constraint = addDays(pred.endDate, dep.lagDays + 1);
          break;
      }
      if (diffDays(start, constraint) > 0) start = constraint;
    }

    const end = addDays(start, duration - 1);
    result[id] = { startDate: start, endDate: end };
    if (start !== task.startDate || end !== task.endDate) changed.push(id);
  }

  return { tasks: result, changed };
}

export function criticalPathIds(
  tasks: TaskDates[],
  dependencies: DependencyInput[],
  projectEnd: string | null,
): string[] {
  if (!tasks.length) return [];
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const predecessors = new Map<string, string[]>();
  dependencies.forEach((dep) => {
    if (!predecessors.has(dep.successorId)) predecessors.set(dep.successorId, []);
    predecessors.get(dep.successorId)!.push(dep.predecessorId);
  });

  const end = projectEnd ?? tasks.reduce((max, task) => (task.endDate > max ? task.endDate : max), tasks[0].endDate);
  const critical = new Set<string>();

  const visit = (id: string, depth: number) => {
    if (depth > 300 || critical.has(id)) return;
    critical.add(id);
    (predecessors.get(id) ?? []).forEach((pred) => visit(pred, depth + 1));
  };

  tasks.filter((task) => task.endDate === end).forEach((task) => visit(task.id, 0));
  const hasPred = new Set(dependencies.map((d) => d.successorId));
  if ([...critical].every((id) => hasPred.has(id)) && critical.size === tasks.length) {
    // Entire network is chained; treat the longest chain as critical instead.
    const longest = tasks.reduce((acc, task) => {
      const span = diffDays(task.startDate, task.endDate);
      return span > acc.span ? { id: task.id, span } : acc;
    }, { id: tasks[0].id, span: -1 });
    return [longest.id, ...(byId.has(longest.id) ? [] : [])];
  }
  return [...critical];
}
