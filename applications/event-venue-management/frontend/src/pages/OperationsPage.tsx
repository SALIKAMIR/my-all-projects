import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarClock, ClipboardList, Trash2, Truck, UserPlus, Users } from 'lucide-react';
import { Badge, PriorityBadge, TaskStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { Field, FormGrid, Input, Select } from '../design-system/Field';
import { MetricCard } from '../design-system/MetricCard';
import { Modal } from '../design-system/Modal';
import { PageHeader } from '../design-system/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Page } from '../components/Page';
import { useTeamOptions, useVendorOptions } from '../hooks/useLookups';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { operationsApi } from '../services/calendar';
import { formatDate, formatTime, money, number, titleCase } from '../utils/format';

export default function OperationsPage() {
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [tab, setTab] = useState('staff');
  const [staffDraft, setStaffDraft] = useState({ userId: '', role: 'Crew', notes: '' });
  const [vendorDraft, setVendorDraft] = useState({ vendorId: '', service: '', amount: '', status: 'CONFIRMED' });
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({ queryKey: ['operations', 'overview'], queryFn: () => operationsApi.overview() });
  const team = useTeamOptions();
  const vendors = useVendorOptions();

  const activeEvent = useMemo(() => query.data?.items.find((item) => item.id === openEventId) ?? null, [query.data, openEventId]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['operations'] });
    queryClient.invalidateQueries({ queryKey: ['events'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const assignStaff = useMutation({
    mutationFn: (eventId: string) =>
      operationsApi.assignStaff(eventId, { userId: staffDraft.userId, role: staffDraft.role.trim() || 'Crew', notes: staffDraft.notes.trim() || null }),
    onSuccess: () => {
      toast.success('Crew assigned');
      setStaffDraft({ userId: '', role: 'Crew', notes: '' });
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not assign crew'),
  });

  const removeStaff = useMutation({
    mutationFn: (vars: { eventId: string; assignmentId: string }) => operationsApi.removeStaff(vars.eventId, vars.assignmentId),
    onSuccess: () => {
      toast.success('Crew assignment removed');
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not remove the assignment'),
  });

  const assignVendor = useMutation({
    mutationFn: (eventId: string) =>
      operationsApi.assignVendor(eventId, {
        vendorId: vendorDraft.vendorId,
        service: vendorDraft.service.trim() || null,
        amount: Number(vendorDraft.amount || 0),
        status: vendorDraft.status,
      }),
    onSuccess: () => {
      toast.success('Vendor assigned');
      setVendorDraft({ vendorId: '', service: '', amount: '', status: 'CONFIRMED' });
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not assign the vendor'),
  });

  const removeVendor = useMutation({
    mutationFn: (vars: { eventId: string; assignmentId: string }) => operationsApi.removeVendor(vars.eventId, vars.assignmentId),
    onSuccess: () => {
      toast.success('Vendor assignment removed');
      refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not remove the vendor'),
  });

  const items = query.data?.items ?? [];
  const totalTasks = items.reduce((sum, item) => sum + item.tasks.length, 0);
  const doneTasks = items.reduce((sum, item) => sum + item.tasks.filter((task) => task.status === 'COMPLETED').length, 0);
  const averageReadiness = items.length ? Math.round(items.reduce((sum, item) => sum + item.readiness, 0) / items.length) : 0;

  return (
    <Page>
      <PageHeader
        eyebrow="Deliver"
        title="Event operations"
        description="Preparation readiness for live events — crew, suppliers, timelines and remaining tasks."
        actions={
          can('events.write') ? (
            <ButtonLink to="/events" variant="secondary">
              All events
            </ButtonLink>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Live productions" value={number(items.length)} hint="Active events in preparation" icon={<CalendarClock className="h-4 w-4" />} />
        <MetricCard label="Average readiness" value={`${averageReadiness}%`} hint="Based on tasks and assignments" icon={<ClipboardList className="h-4 w-4" />} />
        <MetricCard label="Tasks complete" value={`${doneTasks}/${totalTasks}`} hint={`${totalTasks - doneTasks} still open`} icon={<ClipboardList className="h-4 w-4" />} />
        <MetricCard label="Crew assigned" value={number(items.reduce((sum, item) => sum + item.staff.length, 0))} hint="Across all live events" icon={<Users className="h-4 w-4" />} />
      </div>

      {query.isLoading ? (
        <LoadingBlock rows={5} />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load operations'} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="No events in preparation"
          description="Once an event is confirmed and scheduled it appears here with its run-of-show."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {items.map((event) => {
            const done = event.tasks.filter((task) => task.status === 'COMPLETED').length;
            return (
              <Card key={event.id} className="flex flex-col">
                <CardHeader
                  title={<Link to={`/events/${event.id}`} className="hover:underline">{event.title}</Link>}
                  subtitle={`${event.code} · ${formatDate(event.startAt)} · ${event.venue?.name ?? 'Venue not set'}`}
                  action={
                    <Button size="sm" variant="ghost" onClick={() => { setOpenEventId(event.id); setTab('staff'); }} aria-label={`Manage ${event.title}`}>
                      <ArrowUpRight className="h-4 w-4" />
                    </Button>
                  }
                />
                <CardBody className="flex-1 space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-muted">Readiness</span>
                      <span className="font-medium tabular-nums text-ink">{event.readiness}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
                      <div className="h-full rounded-full bg-ink transition-all duration-500" style={{ width: `${event.readiness}%` }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Stat label="Tasks" value={`${done}/${event.tasks.length}`} />
                    <Stat label="Crew" value={String(event.staff.length)} />
                    <Stat label="Vendors" value={String(event.vendors.length)} />
                  </div>
                  {event.vendors.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {event.vendors.slice(0, 3).map((assignment) => (
                        <Badge key={assignment.id} tone="neutral">
                          {assignment.vendor.name}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  <Button size="sm" variant="secondary" className="w-full" onClick={() => { setOpenEventId(event.id); setTab('staff'); }}>
                    Open operations
                  </Button>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(activeEvent)}
        onClose={() => setOpenEventId(null)}
        size="lg"
        title={activeEvent?.title ?? 'Event operations'}
        description={activeEvent ? `${activeEvent.code} · ${formatDate(activeEvent.startAt)} · readiness ${activeEvent.readiness}%` : undefined}
        footer={
          activeEvent ? (
            <div className="flex w-full items-center justify-between">
              <span className="text-[11px] text-faint">Changes are saved to the event record.</span>
              <Link to={`/events/${activeEvent.id}`} className="text-[11.5px] font-medium text-ink underline-offset-2 hover:underline">
                Open event workspace
              </Link>
            </div>
          ) : null
        }
      >
        {activeEvent ? (
          <div className="space-y-5">
            <Tabs
              items={[
                { value: 'staff', label: 'Crew', count: activeEvent.staff.length },
                { value: 'vendors', label: 'Vendors', count: activeEvent.vendors.length },
                { value: 'tasks', label: 'Tasks', count: activeEvent.tasks.length },
                { value: 'timeline', label: 'Run of show', count: activeEvent.timeline.length },
              ]}
              value={tab}
              onChange={setTab}
            />

            {tab === 'staff' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  {activeEvent.staff.length === 0 ? <p className="text-[12px] text-faint">No crew assigned yet.</p> : null}
                  {activeEvent.staff.map((assignment) => (
                    <div key={assignment.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                      <div>
                        <p className="text-[12.5px] font-medium text-ink">{assignment.user.name}</p>
                        <p className="text-[11px] text-faint">
                          {assignment.role}
                          {assignment.notes ? ` · ${assignment.notes}` : ''}
                        </p>
                      </div>
                      {can('operations.write') ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove ${assignment.user.name}`}
                          onClick={() => removeStaff.mutate({ eventId: activeEvent.id, assignmentId: assignment.id })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
                {can('operations.write') ? (
                  <div className="rounded-lg bg-surface p-3.5">
                    <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Assign crew</p>
                    <FormGrid>
                      <Field label="Team member">
                        <Select value={staffDraft.userId} onChange={(event) => setStaffDraft((draft) => ({ ...draft, userId: event.target.value }))}>
                          <option value="">Select a member…</option>
                          {(team.data ?? []).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="On-site role">
                        <Input value={staffDraft.role} onChange={(event) => setStaffDraft((draft) => ({ ...draft, role: event.target.value }))} />
                      </Field>
                    </FormGrid>
                    <Field label="Notes" className="mt-3">
                      <Input value={staffDraft.notes} onChange={(event) => setStaffDraft((draft) => ({ ...draft, notes: event.target.value }))} placeholder="Arrival 07:00, loading dock B" />
                    </Field>
                    <Button
                      className="mt-3"
                      size="sm"
                      loading={assignStaff.isPending}
                      disabled={!staffDraft.userId}
                      onClick={() => assignStaff.mutate(activeEvent.id)}
                      icon={<UserPlus className="h-3.5 w-3.5" />}
                    >
                      Assign to event
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === 'vendors' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  {activeEvent.vendors.length === 0 ? <p className="text-[12px] text-faint">No vendors assigned yet.</p> : null}
                  {activeEvent.vendors.map((assignment) => (
                    <div key={assignment.id} className="rounded-lg border border-line px-3 py-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[12.5px] font-medium text-ink">{assignment.vendor.name}</p>
                          <p className="text-[11px] text-faint">
                            {titleCase(assignment.vendor.category)}
                            {assignment.service ? ` · ${assignment.service}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] tabular-nums text-ink">{money(assignment.amount, currency)}</span>
                          <Badge tone={assignment.status === 'CONFIRMED' ? 'positive' : 'outline'}>{titleCase(assignment.status)}</Badge>
                          {can('operations.write') ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Remove ${assignment.vendor.name}`}
                              onClick={() => removeVendor.mutate({ eventId: activeEvent.id, assignmentId: assignment.id })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                {can('operations.write') ? (
                  <div className="rounded-lg bg-surface p-3.5">
                    <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Assign vendor</p>
                    <FormGrid columns={3}>
                      <Field label="Vendor">
                        <Select value={vendorDraft.vendorId} onChange={(event) => setVendorDraft((draft) => ({ ...draft, vendorId: event.target.value }))}>
                          <option value="">Select…</option>
                          {(vendors.data ?? []).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Service">
                        <Input value={vendorDraft.service} onChange={(event) => setVendorDraft((draft) => ({ ...draft, service: event.target.value }))} placeholder="Dinner service" />
                      </Field>
                      <Field label="Agreed amount">
                        <Input type="number" min={0} step="0.01" value={vendorDraft.amount} onChange={(event) => setVendorDraft((draft) => ({ ...draft, amount: event.target.value }))} />
                      </Field>
                    </FormGrid>
                    <div className="mt-3 flex items-end gap-3">
                      <Field label="Status">
                        <Select value={vendorDraft.status} onChange={(event) => setVendorDraft((draft) => ({ ...draft, status: event.target.value }))}>
                          <option value="CONFIRMED">Confirmed</option>
                          <option value="PENDING">Pending</option>
                          <option value="CANCELLED">Cancelled</option>
                        </Select>
                      </Field>
                      <Button
                        size="sm"
                        loading={assignVendor.isPending}
                        disabled={!vendorDraft.vendorId}
                        onClick={() => assignVendor.mutate(activeEvent.id)}
                        icon={<Truck className="h-3.5 w-3.5" />}
                      >
                        Assign vendor
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === 'tasks' ? (
              <div className="space-y-2">
                {activeEvent.tasks.length === 0 ? <p className="text-[12px] text-faint">No tasks for this event.</p> : null}
                {activeEvent.tasks.map((task) => (
                  <div key={task.id} className="flex items-start justify-between gap-3 rounded-lg border border-line px-3 py-2.5">
                    <div>
                      <p className={`text-[12.5px] ${task.status === 'COMPLETED' ? 'text-faint line-through' : 'text-ink'}`}>{task.title}</p>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {task.dueAt ? `Due ${formatDate(task.dueAt, 'short')}` : 'No due date'}
                        {task.assignee ? ` · ${task.assignee.name}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <PriorityBadge priority={task.priority} />
                      <TaskStatusBadge status={task.status} />
                    </div>
                  </div>
                ))}
                <Link to="/tasks" className="inline-flex items-center gap-1 pt-1 text-[11.5px] font-medium text-ink hover:underline">
                  Open task board <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            ) : null}

            {tab === 'timeline' ? (
              <div className="space-y-2">
                {activeEvent.timeline.length === 0 ? <p className="text-[12px] text-faint">No run-of-show blocks yet. Add them from the event workspace.</p> : null}
                {activeEvent.timeline.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 rounded-lg border border-line px-3 py-2.5">
                    <span className="w-[74px] shrink-0 text-[11px] tabular-nums text-faint">
                      {formatTime(item.startAt)}
                      {item.endAt ? `–${formatTime(item.endAt)}` : ''}
                    </span>
                    <div>
                      <p className="text-[12.5px] text-ink">{item.title}</p>
                      <p className="text-[11px] text-faint">
                        {titleCase(item.kind)}
                        {item.location ? ` · ${item.location}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface py-2">
      <p className="text-[14px] font-medium tabular-nums text-ink">{value}</p>
      <p className="text-[10px] uppercase tracking-[0.08em] text-faint">{label}</p>
    </div>
  );
}
