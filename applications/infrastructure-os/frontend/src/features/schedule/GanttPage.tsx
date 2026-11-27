import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarRange,
  Camera,
  ChevronDown,
  ChevronRight,
  Link2,
  Minus,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { addDays, date, daysBetween, percent, today } from '@/lib/format';
import type { Dependency, ScheduleTask } from '@/lib/types';
import { useAuth } from '@/store/auth';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  ProgressBar,
  Select,
  Spinner,
  Toolbar,
} from '@/components/ui/primitives';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker, useProjects } from '@/components/ProjectPicker';

interface ScheduleResponse {
  tasks: ScheduleTask[];
  dependencies: Dependency[];
  baselines: { id: string; name: string; created_at: string }[];
  criticalPath: string[];
  cycleFree: boolean;
}

const ROW_HEIGHT = 36;
const ZOOM = { day: 34, week: 15, month: 5.2 } as const;
type Zoom = keyof typeof ZOOM;

const STATUS_COLOR: Record<string, string> = {
  completed: '#45c08a',
  in_progress: '#f0a029',
  planned: '#59616e',
  blocked: '#ef6b6b',
  cancelled: '#3a4048',
};

export function GanttPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { has } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const projectId = id ?? params.get('projectId') ?? '';
  const [zoom, setZoom] = useState<Zoom>('week');
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [editing, setEditing] = useState<ScheduleTask | null>(null);
  const [creating, setCreating] = useState(false);
  const [dependencyOpen, setDependencyOpen] = useState(false);
  const [baselineOpen, setBaselineOpen] = useState(false);
  const [preview, setPreview] = useState<Record<string, { start: string; end: string }>>({});
  const [undoStack, setUndoStack] = useState<{ taskId: string; start: string; end: string }[]>([]);
  const [redoStack, setRedoStack] = useState<{ taskId: string; start: string; end: string }[]>([]);
  const dragRef = useRef<{ id: string; mode: 'move' | 'resize'; startX: number; start: string; end: string } | null>(null);
  const [dragging, setDragging] = useState(false);

  const { data: projectData } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.get<{ project: { name: string; code: string }; phases: { id: string; name: string }[] }>(`/api/projects/${projectId}`),
    enabled: Boolean(projectId),
  });

  const schedule = useQuery({
    queryKey: ['schedule', projectId],
    queryFn: () => api.get<ScheduleResponse>(`/api/projects/${projectId}/schedule`),
    enabled: Boolean(projectId),
  });

  const updateTask = useMutation({
    mutationFn: (input: { taskId: string; patch: Record<string, unknown> }) =>
      api.patch<{ recalculated: Record<string, { startDate: string; endDate: string }> | null }>(
        `/api/projects/${projectId}/tasks/${input.taskId}`,
        input.patch,
      ),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      const patch = variables.patch;
      if (patch.startDate && patch.endDate) {
        setUndoStack((stack) => [
          ...stack.slice(-19),
          {
            taskId: variables.taskId,
            start: String(patch.startDate),
            end: String(patch.endDate),
          },
        ]);
        setRedoStack([]);
      }
    },
    onError: (error) => toast.error('Schedule update failed', errorMessage(error)),
  });

  const px = ZOOM[zoom];
  const tasks = schedule.data?.tasks ?? [];
  const deps = schedule.data?.dependencies ?? [];
  const critical = new Set(schedule.data?.criticalPath ?? []);

  const phases = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    tasks.forEach((task) => {
      if (task.phase_id) map.set(task.phase_id, { id: task.phase_id, name: `Phase ${task.wbs_code?.split('.')[0] ?? ''}` });
    });
    return [...map.values()];
  }, [tasks]);

  const range = useMemo(() => {
    if (!tasks.length) {
      return { start: addDays(today(), -14), end: addDays(today(), 60), days: 74 };
    }
    const starts = tasks.map((task) => task.start_date).sort();
    const ends = tasks.map((task) => task.end_date).sort();
    const start = addDays(starts[0], -10);
    const end = addDays(ends[ends.length - 1], 14);
    return { start, end, days: Math.max(30, daysBetween(start, end)) };
  }, [tasks]);

  const visibleRows = useMemo(() => {
    const rows: { type: 'phase' | 'task'; id: string; name: string; task?: ScheduleTask; count?: number }[] = [];
    const byPhase = new Map<string, ScheduleTask[]>();
    tasks.forEach((task) => {
      const key = task.phase_id ?? 'unassigned';
      if (!byPhase.has(key)) byPhase.set(key, []);
      byPhase.get(key)!.push(task);
    });
    byPhase.forEach((list, key) => {
      if (key !== 'unassigned') {
        const name = projectData?.phases.find((phase) => phase.id === key)?.name ?? 'Phase';
        rows.push({ type: 'phase', id: key, name, count: list.length });
        if (collapsed.includes(key)) return;
      }
      list.sort((a, b) => a.sort_order - b.sort_order).forEach((task) => {
        rows.push({ type: 'task', id: task.id, name: task.name, task });
      });
    });
    return rows;
  }, [tasks, collapsed, projectData?.phases]);

  const rowIndexById = useMemo(() => {
    const map = new Map<string, number>();
    visibleRows.forEach((row, index) => {
      if (row.type === 'task') map.set(row.id, index);
    });
    return map;
  }, [visibleRows]);

  const startDrag = useCallback(
    (event: React.PointerEvent, task: ScheduleTask, mode: 'move' | 'resize') => {
      if (!has('schedule.edit')) return;
      event.stopPropagation();
      event.preventDefault();
      dragRef.current = { id: task.id, mode, startX: event.clientX, start: task.start_date, end: task.end_date };
      setDragging(true);
    },
    [has],
  );

  useEffect(() => {
    if (!dragging) return;
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const deltaDays = Math.round((event.clientX - drag.startX) / px);
      if (drag.mode === 'move') {
        setPreview({
          [drag.id]: { start: addDays(drag.start, deltaDays), end: addDays(drag.end, deltaDays) },
        });
      } else {
        const nextEnd = addDays(drag.end, deltaDays);
        setPreview({
          [drag.id]: { start: drag.start, end: nextEnd < drag.start ? drag.start : nextEnd },
        });
      }
    };
    const onUp = () => {
      const drag = dragRef.current;
      const change = drag ? preview[drag.id] : null;
      dragRef.current = null;
      setDragging(false);
      setPreview({});
      if (!drag || !change) return;
      if (change.start === drag.start && change.end === drag.end) return;
      updateTask.mutate({
        taskId: drag.id,
        patch: { startDate: change.start, endDate: change.end },
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging, preview, px, updateTask]);

  const createDependency = useMutation({
    mutationFn: (body: { predecessorId: string; successorId: string; type: string; lagDays: number }) =>
      api.post(`/api/projects/${projectId}/dependencies`, body),
    onSuccess: () => {
      toast.success('Dependency linked');
      setDependencyOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] });
    },
    onError: (error) => toast.error('Could not link tasks', errorMessage(error)),
  });

  const removeDependency = useMutation({
    mutationFn: (dependencyId: string) => api.delete(`/api/projects/${projectId}/dependencies/${dependencyId}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] }),
    onError: (error) => toast.error('Could not remove dependency', errorMessage(error)),
  });

  const captureBaseline = useMutation({
    mutationFn: (name: string) => api.post(`/api/projects/${projectId}/baselines`, { name }),
    onSuccess: () => {
      toast.success('Baseline captured');
      setBaselineOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] });
    },
    onError: (error) => toast.error('Could not capture baseline', errorMessage(error)),
  });

  const deleteTask = useMutation({
    mutationFn: (taskId: string) => api.delete(`/api/projects/${projectId}/tasks/${taskId}`),
    onSuccess: () => {
      toast.success('Task deleted');
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] });
    },
    onError: (error) => toast.error('Could not delete task', errorMessage(error)),
  });

  const undo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((stack) => stack.slice(0, -1));
    setRedoStack((stack) => [...stack, last]);
    updateTask.mutate({ taskId: last.taskId, patch: { startDate: last.start, endDate: last.end } });
  };

  const redo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((stack) => stack.slice(0, -1));
    setUndoStack((stack) => [...stack, next]);
    updateTask.mutate({ taskId: next.taskId, patch: { startDate: next.start, endDate: next.end } });
  };

  if (!projectId) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Planning & scheduling" title="Gantt Timeline" description="Select a project to open its interactive schedule." />
        <EmptyState
          title="Choose a project"
          description="The Gantt planner is project-scoped so dependencies and critical path stay precise."
          action={<ProjectPicker value="" onChange={(next) => setParams(next ? { projectId: next } : {})} />}
        />
      </div>
    );
  }

  if (schedule.isLoading) return <Spinner label="Loading schedule" />;
  if (schedule.error) return <EmptyState title="Could not load schedule" description={errorMessage(schedule.error)} />;

  const totalWidth = range.days * px;

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow={`${projectData?.project.code ?? ''} · schedule`}
        title="Gantt Timeline"
        description="Drag bars to move work, drag the right edge to change duration. Dependent dates recalculate on save."
        actions={
          <>
            <ProjectPicker
              value={projectId}
              onChange={(next) => {
                if (id) window.location.href = `/schedule/gantt?projectId=${next}`;
                else setParams(next ? { projectId: next } : {});
              }}
            />
            {has('schedule.edit') ? (
              <>
                <Button size="sm" variant="ghost" onClick={undo} disabled={!undoStack.length} aria-label="Undo schedule change">
                  <Undo2 className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={redo} disabled={!redoStack.length} aria-label="Redo schedule change">
                  <Redo2 className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setDependencyOpen(true)}>
                  <Link2 className="h-3.5 w-3.5" /> Link
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setBaselineOpen(true)}>
                  <Camera className="h-3.5 w-3.5" /> Baseline
                </Button>
                <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
                  <Plus className="h-3.5 w-3.5" /> Task
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Toolbar>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => setZoom('day')} aria-pressed={zoom === 'day'}>
            Day
          </Button>
          <Button size="sm" variant={zoom === 'week' ? 'subtle' : 'ghost'} onClick={() => setZoom('week')}>
            Week
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setZoom('month')}>
            Month
          </Button>
        </div>
        <span className="text-ink-faint">|</span>
        <Button size="sm" variant="ghost" onClick={() => setZoom(zoom === 'day' ? 'week' : zoom === 'week' ? 'month' : 'day')} aria-label="Zoom out">
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setZoom(zoom === 'month' ? 'week' : zoom === 'week' ? 'day' : 'day')} aria-label="Zoom in">
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        <div className="ml-auto flex items-center gap-3 text-[11px] text-ink-muted">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#45c08a]" /> Complete</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#f0a029]" /> In progress</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#59616e]" /> Planned</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-danger" /> Critical path</span>
        </div>
      </Toolbar>

      {!schedule.data?.cycleFree ? (
        <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          A dependency cycle exists in this schedule. Remove the circular link before recalculating dates.
        </p>
      ) : null}

      <div className="panel overflow-hidden">
        <div className="flex border-b border-hairline text-[10px] uppercase tracking-wider text-ink-faint">
          <div className="sticky left-0 z-10 w-[300px] shrink-0 border-r border-hairline bg-surface-raised px-3 py-2">
            Work breakdown
          </div>
          <div className="relative flex-1 overflow-hidden">
            <div className="relative h-8" style={{ width: totalWidth }}>
              {monthTicks(range.start, range.days, px).map((tick) => (
                <div
                  key={tick.label + tick.left}
                  className="absolute top-0 border-l border-hairline py-2 pl-2 text-[10px] text-ink-muted"
                  style={{ left: tick.left, width: tick.width }}
                >
                  {tick.label}
                </div>
              ))}
            </div>
            <div className="relative h-6 border-t border-hairline" style={{ width: totalWidth }}>
              {dayTicks(range.start, range.days, px, zoom).map((tick) => (
                <div
                  key={tick.left}
                  className="absolute top-0 h-full border-l border-hairline/60 pl-1 pt-1 text-[9px] text-ink-faint"
                  style={{ left: tick.left }}
                >
                  {tick.label}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex max-h-[65vh] overflow-auto scroll-thin">
          <div className="sticky left-0 z-10 w-[300px] shrink-0 border-r border-hairline bg-surface-raised">
            {visibleRows.map((row) =>
              row.type === 'phase' ? (
                <button
                  key={`phase-${row.id}`}
                  type="button"
                  onClick={() =>
                    setCollapsed((current) =>
                      current.includes(row.id) ? current.filter((value) => value !== row.id) : [...current, row.id],
                    )
                  }
                  className="flex h-9 w-full items-center gap-1 border-b border-hairline/60 bg-surface-panel px-2 text-left text-[11px] font-medium uppercase tracking-wider text-ink-muted"
                  style={{ height: ROW_HEIGHT }}
                >
                  {collapsed.includes(row.id) ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  <span className="truncate">{row.name}</span>
                  <span className="ml-auto text-[10px] text-ink-faint">{row.count}</span>
                </button>
              ) : (
                <button
                  key={`task-${row.id}`}
                  type="button"
                  onClick={() => row.task && setEditing(row.task)}
                  className="flex w-full items-center gap-2 border-b border-hairline/50 px-3 text-left hover:bg-surface-hover/60"
                  style={{ height: ROW_HEIGHT }}
                >
                  <span className="w-7 shrink-0 text-[10px] text-ink-faint">{row.task?.wbs_code ?? ''}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-ink-soft">{row.name}</span>
                  {row.task?.is_milestone ? <Badge tone="warning">M</Badge> : null}
                  <span className="numeric shrink-0 text-[10px] text-ink-faint">{percent(row.task?.progress ?? 0, 0)}</span>
                </button>
              ),
            )}
            {!visibleRows.length ? (
              <p className="p-4 text-xs text-ink-muted">No tasks yet. Add the first task to build the plan.</p>
            ) : null}
          </div>

          <div className="relative flex-1" style={{ minWidth: totalWidth }}>
            <div className="relative" style={{ width: totalWidth, height: visibleRows.length * ROW_HEIGHT }}>
              {visibleRows.map((row, index) => (
                <div
                  key={`grid-${row.type}-${row.id}`}
                  className={`absolute left-0 w-full border-b border-hairline/40 ${
                    row.type === 'phase' ? 'bg-surface-panel/60' : ''
                  }`}
                  style={{ top: index * ROW_HEIGHT, height: ROW_HEIGHT }}
                />
              ))}

              {/* today line */}
              {(() => {
                const offset = daysBetween(range.start, today()) * px;
                if (offset < 0 || offset > totalWidth) return null;
                return (
                  <div className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-amber/70" style={{ left: offset }}>
                    <span className="absolute -top-0 left-1 rounded bg-amber px-1 text-[9px] font-medium text-[#1a1205]">
                      Today
                    </span>
                  </div>
                );
              })()}

              {/* dependency connectors */}
              <svg className="pointer-events-none absolute inset-0 z-20" width={totalWidth} height={visibleRows.length * ROW_HEIGHT}>
                {deps.map((dep) => {
                  const fromIndex = rowIndexById.get(dep.predecessor_id);
                  const toIndex = rowIndexById.get(dep.successor_id);
                  if (fromIndex === undefined || toIndex === undefined) return null;
                  const pred = tasks.find((task) => task.id === dep.predecessor_id);
                  const succ = tasks.find((task) => task.id === dep.successor_id);
                  if (!pred || !succ) return null;
                  const predDates = preview[pred.id] ?? { start: pred.start_date, end: pred.end_date };
                  const succDates = preview[succ.id] ?? { start: succ.start_date, end: succ.end_date };
                  const x1 = daysBetween(range.start, predDates.end) * px;
                  const x2 = daysBetween(range.start, succDates.start) * px;
                  const y1 = fromIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
                  const y2 = toIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
                  const midX = Math.max(x1 + 10, x2 - 10);
                  return (
                    <g key={dep.id}>
                      <path
                        d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={critical.has(pred.id) ? 'rgba(239,107,107,0.55)' : 'rgba(143,153,166,0.45)'}
                        strokeWidth={1}
                        strokeDasharray={dep.type === 'FS' ? undefined : '4 3'}
                      />
                      <circle cx={x2} cy={y2} r={2.5} fill={critical.has(pred.id) ? '#ef6b6b' : '#8f99a6'} />
                    </g>
                  );
                })}
              </svg>

              {visibleRows.map((row, index) => {
                if (row.type !== 'task' || !row.task) return null;
                const task = row.task;
                const dates = preview[task.id] ?? { start: task.start_date, end: task.end_date };
                const left = daysBetween(range.start, dates.start) * px;
                const width = Math.max(6, (daysBetween(dates.start, dates.end) + 1) * px);
                const isCritical = critical.has(task.id);
                return (
                  <div key={`bar-${task.id}`} className="absolute" style={{ top: index * ROW_HEIGHT, left: 0, width: '100%', height: ROW_HEIGHT }}>
                    {task.baseline_start && task.baseline_end ? (
                      <div
                        className="absolute rounded-sm bg-ink-faint/30"
                        style={{
                          left: daysBetween(range.start, task.baseline_start) * px,
                          width: Math.max(4, (daysBetween(task.baseline_start, task.baseline_end) + 1) * px),
                          top: ROW_HEIGHT - 9,
                          height: 3,
                        }}
                        title={`Baseline ${task.baseline_start} → ${task.baseline_end}`}
                      />
                    ) : null}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`${task.name}, ${dates.start} to ${dates.end}`}
                      onPointerDown={(event) => startDrag(event, task, 'move')}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') setEditing(task);
                        if (has('schedule.edit') && event.key === 'ArrowRight') {
                          updateTask.mutate({
                            taskId: task.id,
                            patch: { startDate: addDays(dates.start, 1), endDate: addDays(dates.end, 1) },
                          });
                        }
                        if (has('schedule.edit') && event.key === 'ArrowLeft') {
                          updateTask.mutate({
                            taskId: task.id,
                            patch: { startDate: addDays(dates.start, -1), endDate: addDays(dates.end, -1) },
                          });
                        }
                      }}
                      className={`absolute flex items-center rounded-sm text-[10px] text-[#0f1115] transition-shadow ${
                        dragging ? 'cursor-grabbing' : 'cursor-grab'
                      } ${isCritical ? 'ring-1 ring-danger/70' : ''}`}
                      style={{
                        left,
                        width,
                        top: 9,
                        height: 18,
                        backgroundColor: STATUS_COLOR[task.status] ?? '#59616e',
                        opacity: task.status === 'cancelled' ? 0.5 : 1,
                      }}
                      title={`${task.name}\n${dates.start} → ${dates.end}\n${percent(task.progress)} complete`}
                    >
                      <span className="truncate px-1.5 font-medium">
                        {width > 70 ? `${Math.round(Number(task.progress))}%` : ''}
                      </span>
                      <span
                        role="separator"
                        aria-label="Resize duration"
                        onPointerDown={(event) => startDrag(event, task, 'resize')}
                        className="absolute right-0 top-0 h-full w-2 cursor-ew-resize border-l border-black/20"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <div className="panel p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-faint">Baselines</p>
          <ul className="mt-1 space-y-1 text-xs text-ink-soft">
            {schedule.data?.baselines.length ? (
              schedule.data.baselines.map((baseline) => (
                <li key={baseline.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">{baseline.name}</span>
                  <span className="text-[10px] text-ink-faint">{date(baseline.created_at)}</span>
                </li>
              ))
            ) : (
              <li className="text-ink-muted">No baseline captured.</li>
            )}
          </ul>
        </div>
        <div className="panel p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-faint">Dependencies</p>
          <ul className="mt-1 max-h-28 space-y-1 overflow-y-auto text-xs text-ink-soft scroll-thin">
            {deps.length ? (
              deps.map((dep) => {
                const pred = tasks.find((task) => task.id === dep.predecessor_id);
                const succ = tasks.find((task) => task.id === dep.successor_id);
                return (
                  <li key={dep.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {pred?.name ?? '—'} → {succ?.name ?? '—'} ({dep.type}
                      {dep.lag_days ? ` +${dep.lag_days}d` : ''})
                    </span>
                    {has('schedule.edit') ? (
                      <button
                        type="button"
                        onClick={() => removeDependency.mutate(dep.id)}
                        className="text-ink-faint hover:text-danger"
                        aria-label="Remove dependency"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    ) : null}
                  </li>
                );
              })
            ) : (
              <li className="text-ink-muted">No links yet.</li>
            )}
          </ul>
        </div>
        <div className="panel p-3">
          <p className="text-[10px] uppercase tracking-wider text-ink-faint">Schedule summary</p>
          <dl className="mt-1 space-y-1 text-xs text-ink-soft">
            <div className="flex justify-between"><dt>Tasks</dt><dd className="numeric">{tasks.length}</dd></div>
            <div className="flex justify-between"><dt>Critical path items</dt><dd className="numeric">{critical.size}</dd></div>
            <div className="flex justify-between"><dt>Start</dt><dd>{date(range.start)}</dd></div>
            <div className="flex justify-between"><dt>Finish</dt><dd>{date(range.end)}</dd></div>
          </dl>
        </div>
      </div>

      <TaskModal
        open={creating || Boolean(editing)}
        task={editing}
        projectId={projectId}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={() => {
          setCreating(false);
          setEditing(null);
          void queryClient.invalidateQueries({ queryKey: ['schedule', projectId] });
        }}
        onDelete={
          editing && has('schedule.delete')
            ? () => deleteTask.mutate(editing.id)
            : undefined
        }
      />

      <DependencyModal
        open={dependencyOpen}
        tasks={tasks}
        onClose={() => setDependencyOpen(false)}
        onLink={(body) => createDependency.mutate(body)}
        loading={createDependency.isPending}
      />

      <BaselineModal
        open={baselineOpen}
        onClose={() => setBaselineOpen(false)}
        onCapture={(name) => captureBaseline.mutate(name)}
        loading={captureBaseline.isPending}
      />
    </div>
  );
}

function monthTicks(start: string, days: number, px: number) {
  const ticks: { label: string; left: number; width: number }[] = [];
  let cursor = start;
  let elapsed = 0;
  while (elapsed < days) {
    const current = new Date(`${cursor}T00:00:00Z`);
    const monthEnd = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 0));
    const remaining = daysBetween(cursor, monthEnd.toISOString().slice(0, 10)) + 1;
    const span = Math.min(remaining, days - elapsed);
    ticks.push({
      label: current.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      left: elapsed * px,
      width: span * px,
    });
    elapsed += span;
    cursor = addDays(cursor, span);
  }
  return ticks;
}

function dayTicks(start: string, days: number, px: number, zoom: Zoom) {
  const ticks: { label: string; left: number }[] = [];
  const step = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 30;
  for (let index = 0; index < days; index += step) {
    const value = addDays(start, index);
    ticks.push({
      label: zoom === 'month' ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : value.slice(5),
      left: index * px,
    });
  }
  return ticks;
}

function TaskModal({
  open,
  task,
  projectId,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  task: ScheduleTask | null;
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const [form, setForm] = useState(() => ({
    name: task?.name ?? '',
    wbsCode: task?.wbs_code ?? '',
    startDate: task?.start_date ?? today(),
    endDate: task?.end_date ?? addDays(today(), 6),
    progress: Number(task?.progress ?? 0),
    status: task?.status ?? 'planned',
    priority: task?.priority ?? 'medium',
    assigneeUserId: task?.assignee_user_id ?? '',
    isMilestone: task?.is_milestone ?? false,
  }));
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setForm({
      name: task?.name ?? '',
      wbsCode: task?.wbs_code ?? '',
      startDate: task?.start_date ?? today(),
      endDate: task?.end_date ?? addDays(today(), 6),
      progress: Number(task?.progress ?? 0),
      status: task?.status ?? 'planned',
      priority: task?.priority ?? 'medium',
      assigneeUserId: task?.assignee_user_id ?? '',
      isMilestone: task?.is_milestone ?? false,
    });
    setError(null);
  }, [open, task]);

  const directory = useQuery({
    queryKey: ['directory'],
    queryFn: () => api.get<{ users: { id: string; full_name: string }[] }>('/api/companies/directory'),
    enabled: open,
  });

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        assigneeUserId: form.assigneeUserId || null,
        progress: Number(form.progress),
      };
      if (task) return api.patch(`/api/projects/${projectId}/tasks/${task.id}`, payload);
      return api.post(`/api/projects/${projectId}/tasks`, payload);
    },
    onSuccess: () => {
      toast.success(task ? 'Task updated' : 'Task created');
      onSaved();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      size="md"
      footer={
        <>
          {onDelete ? (
            <Button variant="danger" onClick={onDelete}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
            {task ? 'Save task' : 'Create task'}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <Field label="Task name" required>
          <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-3">
          <Field label="WBS">
            <Input value={form.wbsCode} onChange={(event) => setForm({ ...form, wbsCode: event.target.value })} />
          </Field>
          <Field label="Start" required>
            <Input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} />
          </Field>
          <Field label="Finish" required>
            <Input type="date" value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
          </Field>
          <Field label="Progress %">
            <Input type="number" min="0" max="100" value={form.progress} onChange={(event) => setForm({ ...form, progress: Number(event.target.value) })} />
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              {['planned', 'in_progress', 'blocked', 'completed', 'cancelled'].map((option) => (
                <option key={option} value={option}>{option.replace('_', ' ')}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>
              {['low', 'medium', 'high', 'critical'].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Responsible person">
          <Select value={form.assigneeUserId} onChange={(event) => setForm({ ...form, assigneeUserId: event.target.value })}>
            <option value="">Unassigned</option>
            {(directory.data?.users ?? []).map((user) => (
              <option key={user.id} value={user.id}>{user.full_name}</option>
            ))}
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={form.isMilestone}
            onChange={(event) => setForm({ ...form, isMilestone: event.target.checked })}
            className="h-4 w-4 accent-amber"
          />
          Mark as milestone
        </label>
        <div className="rounded border border-hairline bg-surface-panel/60 p-2 text-[11px] text-ink-muted">
          Changing dates recalculates dependent tasks on the server. Impossible date ranges and dependency cycles are
          rejected.
        </div>
      </div>
    </Modal>
  );
}

function DependencyModal({
  open,
  tasks,
  onClose,
  onLink,
  loading,
}: {
  open: boolean;
  tasks: ScheduleTask[];
  onClose: () => void;
  onLink: (body: { predecessorId: string; successorId: string; type: string; lagDays: number }) => void;
  loading: boolean;
}) {
  const [form, setForm] = useState({ predecessorId: '', successorId: '', type: 'FS', lagDays: 0 });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Link tasks"
      description="Finish-to-Start is the default. Cycles are rejected before anything is stored."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            loading={loading}
            disabled={!form.predecessorId || !form.successorId}
            onClick={() => onLink(form)}
          >
            Create dependency
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Predecessor" required>
          <Select value={form.predecessorId} onChange={(event) => setForm({ ...form, predecessorId: event.target.value })}>
            <option value="">Select…</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>{task.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Successor" required>
          <Select value={form.successorId} onChange={(event) => setForm({ ...form, successorId: event.target.value })}>
            <option value="">Select…</option>
            {tasks.filter((task) => task.id !== form.predecessorId).map((task) => (
              <option key={task.id} value={task.id}>{task.name}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              {['FS', 'SS', 'FF', 'SF'].map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </Select>
          </Field>
          <Field label="Lag (days)">
            <Input type="number" value={form.lagDays} onChange={(event) => setForm({ ...form, lagDays: Number(event.target.value) })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function BaselineModal({
  open,
  onClose,
  onCapture,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (name: string) => void;
  loading: boolean;
}) {
  const [name, setName] = useState(`Baseline ${new Date().toISOString().slice(0, 10)}`);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Capture baseline"
      description="Stores an immutable snapshot of every task date and progress value."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={loading} onClick={() => onCapture(name)}>Capture</Button>
        </>
      }
    >
      <Field label="Baseline name" required>
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
    </Modal>
  );
}
