import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowUpRight,
  CalendarClock,
  Copy,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { Badge, EventStatusBadge, InvoiceStatusBadge, PriorityBadge, TaskStatusBadge } from '../design-system/Badge';
import { Button, ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { ProgressBar } from '../design-system/Charts';
import { Field, FormGrid, Input, Select, Textarea } from '../design-system/Field';
import { Modal, ConfirmDialog } from '../design-system/Modal';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { ErrorState, InlineNotice, LoadingBlock } from '../design-system/States';
import { Tabs } from '../design-system/Tabs';
import { Page } from '../components/Page';
import { EventFormModal } from '../components/EventFormModal';
import { EntityDocuments } from '../components/Documents';
import { useAuth } from '../providers/AuthProvider';
import { useToast } from '../providers/ToastProvider';
import { ApiError } from '../services/api';
import { eventsApi } from '../services/events';
import { tasksApi } from '../services/tasks';
import { formatDate, formatDateTime, formatRange, formatTime, money, number, titleCase } from '../utils/format';

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'schedule', label: 'Run of show' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'team', label: 'Team & vendors' },
  { value: 'finance', label: 'Finance' },
  { value: 'documents', label: 'Documents' },
];

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can, organization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [timelineDraft, setTimelineDraft] = useState({ title: '', kind: 'ACTIVITY', startAt: '', endAt: '', location: '', notes: '' });
  const currency = organization?.currency ?? 'USD';

  const query = useQuery({
    queryKey: ['events', id],
    queryFn: () => eventsApi.get(id!),
    enabled: Boolean(id),
  });

  const archive = useMutation({
    mutationFn: () => eventsApi.remove(id!),
    onSuccess: () => {
      toast.success('Event archived');
      queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate('/events');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not archive the event'),
  });

  const duplicate = useMutation({
    mutationFn: () => eventsApi.duplicate(id!),
    onSuccess: (data) => {
      toast.success('Event duplicated');
      queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate(`/events/${data.event.id}`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not duplicate the event'),
  });

  const completeTask = useMutation({
    mutationFn: (taskId: string) => tasksApi.update(taskId, { status: 'COMPLETED' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', id] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast.success('Task completed');
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the task'),
  });

  const addTimeline = useMutation({
    mutationFn: () =>
      eventsApi.addTimeline(id!, {
        title: timelineDraft.title.trim(),
        kind: timelineDraft.kind,
        startAt: new Date(timelineDraft.startAt).toISOString(),
        endAt: timelineDraft.endAt ? new Date(timelineDraft.endAt).toISOString() : null,
        location: timelineDraft.location || null,
        notes: timelineDraft.notes || null,
      }),
    onSuccess: () => {
      toast.success('Run-of-show item added');
      setTimelineOpen(false);
      setTimelineDraft({ title: '', kind: 'ACTIVITY', startAt: '', endAt: '', location: '', notes: '' });
      queryClient.invalidateQueries({ queryKey: ['events', id] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not add the item'),
  });

  const removeTimeline = useMutation({
    mutationFn: (itemId: string) => eventsApi.removeTimeline(id!, itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', id] });
      toast.success('Item removed');
    },
  });

  if (query.isLoading) {
    return (
      <Page>
        <LoadingBlock rows={8} />
      </Page>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Page>
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Event not found'} onRetry={() => query.refetch()} />
      </Page>
    );
  }

  const event = query.data.event;
  const tasks = event.tasks ?? [];
  const done = tasks.filter((task) => task.status === 'COMPLETED').length;
  const readiness = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);
  const paid = (event.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const spent = (event.expenses ?? []).reduce((sum, expense) => sum + Number(expense.amount), 0);

  return (
    <Page>
      <PageHeader
        eyebrow={<span className="font-mono">{event.code}</span>}
        backTo={{ to: '/events', label: 'All events' }}
        title={event.title}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{formatRange(event.startAt, event.endAt)}</span>
            <span className="text-line-strong">·</span>
            <span>{event.venue?.name ?? 'No venue assigned'}</span>
            <span className="text-line-strong">·</span>
            <span>{event.client?.name ?? 'No client linked'}</span>
          </span>
        }
        actions={
          <>
            {can('events.write') ? (
              <>
                <Button variant="secondary" onClick={() => duplicate.mutate()} loading={duplicate.isPending} icon={<Copy className="h-3.5 w-3.5" />}>
                  Duplicate
                </Button>
                <Button variant="secondary" onClick={() => setEditOpen(true)} icon={<Pencil className="h-3.5 w-3.5" />}>
                  Edit
                </Button>
              </>
            ) : null}
            {can('operations.read') ? (
              <ButtonLink to="/operations" variant="primary" icon={<Users className="h-3.5 w-3.5" />}>
                Operations
              </ButtonLink>
            ) : null}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={event.status} />
          <PriorityBadge priority={event.priority} />
          <Badge tone="outline">{event.category}</Badge>
          {event.manager ? <Badge tone="neutral">Managed by {event.manager.name}</Badge> : null}
        </div>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Guests expected" value={number(event.expectedGuests)} hint={event.venue ? `at ${event.venue.name}` : 'Venue not assigned'} icon={<Users className="h-4 w-4" />} />
        <MetricCard label="Budget" value={money(event.budget, currency, { decimals: false })} hint={`${money(spent, currency, { compact: true })} committed`} icon={<FileText className="h-4 w-4" />} />
        <MetricCard label="Payments received" value={money(paid, currency, { decimals: false })} hint={`${money(Math.max(0, Number(event.budget) - paid), currency, { compact: true })} of budget outstanding`} icon={<ArrowUpRight className="h-4 w-4" />} />
        <MetricCard label="Readiness" value={`${readiness}%`} hint={`${done} of ${tasks.length} tasks complete`} icon={<CalendarClock className="h-4 w-4" />} />
      </div>

      <Tabs items={TABS} value={tab} onChange={setTab} />

      {tab === 'overview' ? (
        <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
          <div className="space-y-4">
            <Card>
              <CardHeader title="Brief" subtitle={event.description ? undefined : 'No brief captured yet'} />
              <CardBody>
                <p className="whitespace-pre-line text-[13px] leading-relaxed text-muted">
                  {event.description || 'Use Edit to add the creative and operational brief for this event.'}
                </p>
                {event.notes ? (
                  <div className="mt-4 rounded-lg bg-surface px-3.5 py-3">
                    <p className="eyebrow mb-1">Internal notes</p>
                    <p className="whitespace-pre-line text-[12.5px] leading-relaxed text-muted">{event.notes}</p>
                  </div>
                ) : null}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Event details" />
              <CardBody className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <Detail label="Starts" value={formatDateTime(event.startAt)} />
                <Detail label="Ends" value={formatDateTime(event.endAt)} />
                <Detail label="Load-in" value={event.setupAt ? formatDateTime(event.setupAt) : 'Not scheduled'} />
                <Detail label="Category" value={event.category} />
                <Detail
                  label="Venue"
                  value={
                    event.venue ? (
                      <Link to={`/venues/${event.venue.id}`} className="text-ink hover:underline">
                        {event.venue.name}
                      </Link>
                    ) : (
                      'Not assigned'
                    )
                  }
                />
                <Detail
                  label="Client"
                  value={
                    event.client ? (
                      <Link to={`/clients/${event.client.id}`} className="text-ink hover:underline">
                        {event.client.name}
                      </Link>
                    ) : (
                      'Not linked'
                    )
                  }
                />
                <Detail label="Manager" value={event.manager?.name ?? 'Unassigned'} />
                <Detail label="Created" value={formatDate(event.createdAt)} />
              </CardBody>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Readiness" subtitle="Task completion across the production" />
              <CardBody className="space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between text-[12px]">
                    <span className="text-muted">{readiness}% complete</span>
                    <span className="text-faint">{tasks.length - done} open</span>
                  </div>
                  <ProgressBar value={readiness} tone={readiness === 100 ? 'positive' : 'ink'} />
                </div>
                <ButtonLink to={`/tasks?eventId=${event.id}`} variant="secondary" size="sm" className="w-full">
                  Open task board
                </ButtonLink>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Next up" subtitle="First items in the run of show" />
              <CardBody className="space-y-3">
                {(event.timeline ?? []).length === 0 ? (
                  <p className="py-4 text-center text-[12px] text-faint">No run-of-show items yet.</p>
                ) : (
                  (event.timeline ?? []).slice(0, 4).map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[12.5px] font-medium text-ink">{item.title}</p>
                        <p className="mt-0.5 text-[11px] text-faint">
                          {formatTime(item.startAt)}
                          {item.location ? ` · ${item.location}` : ''}
                        </p>
                      </div>
                      <Badge tone="outline">{titleCase(item.kind)}</Badge>
                    </div>
                  ))
                )}
                <button type="button" onClick={() => setTab('schedule')} className="text-[11.5px] font-medium text-ink hover:underline">
                  View full run of show
                </button>
              </CardBody>
            </Card>

            {event.venue ? (
              <Card>
                <CardHeader title="Venue" />
                <CardBody className="space-y-2 text-[12.5px] text-muted">
                  <p className="font-medium text-ink">{event.venue.name}</p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3 w-3" /> {[event.venue.city, event.venue.country].filter(Boolean).join(', ') || 'Location not recorded'}
                  </p>
                  <p>Capacity {number(event.venue.capacity)} · {titleCase(event.venue.venueType)}</p>
                  <Link to={`/venues/${event.venue.id}`} className="inline-flex items-center gap-1 pt-1 text-[11.5px] font-medium text-ink hover:underline">
                    Venue details <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </CardBody>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === 'schedule' ? (
        <Card>
          <CardHeader
            title="Run of show"
            subtitle="Load-in, rehearsals, doors and every programmed moment"
            action={
              can('events.write') ? (
                <Button size="sm" onClick={() => setTimelineOpen(true)} icon={<Plus className="h-3 w-3" />}>
                  Add item
                </Button>
              ) : null
            }
          />
          <CardBody>
            {(event.timeline ?? []).length === 0 ? (
              <p className="py-8 text-center text-[12.5px] text-faint">Nothing scheduled. Add the first item to build the run of show.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-line pl-5">
                {(event.timeline ?? []).map((item) => (
                  <li key={item.id} className="relative">
                    <span className="absolute -left-[23px] top-1.5 h-2 w-2 rounded-full border border-line-strong bg-elevated" />
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-medium text-ink">{item.title}</p>
                          <Badge tone="outline">{titleCase(item.kind)}</Badge>
                        </div>
                        <p className="mt-1 text-[11.5px] text-muted">
                          {formatTime(item.startAt)}
                          {item.endAt ? ` – ${formatTime(item.endAt)}` : ''}
                          {item.location ? ` · ${item.location}` : ''}
                        </p>
                        {item.notes ? <p className="mt-1 max-w-xl text-[11.5px] text-faint">{item.notes}</p> : null}
                      </div>
                      {can('events.write') ? (
                        <Button size="sm" variant="ghost" onClick={() => removeTimeline.mutate(item.id)} aria-label="Remove item">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'tasks' ? (
        <Card>
          <CardHeader
            title="Tasks"
            subtitle={`${done} of ${tasks.length} complete`}
            action={
              <ButtonLink to={`/tasks?eventId=${event.id}`} size="sm" variant="secondary">
                Full board
              </ButtonLink>
            }
          />
          <CardBody className="space-y-2">
            {tasks.length === 0 ? (
              <p className="py-8 text-center text-[12.5px] text-faint">No tasks have been created for this event.</p>
            ) : (
              tasks.map((task) => (
                <div key={task.id} className="flex items-start gap-3 rounded-lg border border-line px-3.5 py-3">
                  <input
                    type="checkbox"
                    checked={task.status === 'COMPLETED'}
                    onChange={() => completeTask.mutate(task.id)}
                    disabled={!can('tasks.write') || task.status === 'COMPLETED'}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-line-strong accent-ink"
                    aria-label={`Mark ${task.title} complete`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`text-[12.5px] font-medium ${task.status === 'COMPLETED' ? 'text-faint line-through' : 'text-ink'}`}>{task.title}</p>
                    <p className="mt-0.5 text-[11px] text-faint">
                      {task.assignee?.name ?? 'Unassigned'} · {task.dueAt ? `due ${formatDate(task.dueAt, 'short')}` : 'no due date'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      ) : null}

      {tab === 'team' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Assigned crew" subtitle={`${(event.staff ?? []).length} team member${(event.staff ?? []).length === 1 ? '' : 's'}`} />
            <CardBody className="space-y-3">
              {(event.staff ?? []).length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No crew assigned yet.</p>
              ) : (
                (event.staff ?? []).map((assignment) => (
                  <div key={assignment.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">{assignment.user.name}</p>
                      <p className="text-[11px] text-faint">{assignment.user.jobTitle ?? assignment.user.email ?? 'Team member'}</p>
                    </div>
                    <Badge tone="neutral">{assignment.role}</Badge>
                  </div>
                ))
              )}
              <ButtonLink to="/operations" size="sm" variant="ghost" className="w-full">
                Manage in operations
              </ButtonLink>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Vendors" subtitle={`${(event.vendors ?? []).length} confirmed partner${(event.vendors ?? []).length === 1 ? '' : 's'}`} />
            <CardBody className="space-y-3">
              {(event.vendors ?? []).length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No vendors assigned yet.</p>
              ) : (
                (event.vendors ?? []).map((assignment) => (
                  <div key={assignment.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">{assignment.vendor.name}</p>
                      <p className="text-[11px] text-faint">{assignment.service ?? titleCase(assignment.vendor.category)}</p>
                    </div>
                    <span className="text-[12px] tabular-nums text-muted">{money(assignment.amount, currency, { decimals: false })}</span>
                  </div>
                ))
              )}
              <ButtonLink to="/operations" size="sm" variant="ghost" className="w-full">
                Manage vendor assignments
              </ButtonLink>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'finance' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Payments" subtitle={`${money(paid, currency, { decimals: false })} received`} />
            <CardBody className="space-y-3">
              {(event.payments ?? []).length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No payments recorded.</p>
              ) : (
                (event.payments ?? []).map((payment) => (
                  <div key={payment.id} className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-medium text-ink">{money(payment.amount, currency)}</p>
                      <p className="text-[11px] text-faint">{titleCase(payment.method)} · {formatDate(payment.paidAt)}</p>
                    </div>
                    <Badge tone="positive">Received</Badge>
                  </div>
                ))
              )}
              <ButtonLink to="/finance" size="sm" variant="ghost" className="w-full">
                Go to finance
              </ButtonLink>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Invoices & expenses" subtitle={`${money(spent, currency, { decimals: false })} in expenses`} />
            <CardBody className="space-y-3">
              {(event.invoices ?? []).map((invoice) => (
                <div key={invoice.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11.5px] text-ink">{invoice.number}</p>
                    <p className="text-[11px] text-faint">{formatDate(invoice.issueDate)} · due {formatDate(invoice.dueDate, 'short')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] tabular-nums text-muted">{money(invoice.total, currency)}</span>
                    <InvoiceStatusBadge status={invoice.status} />
                  </div>
                </div>
              ))}
              {(event.expenses ?? []).slice(0, 5).map((expense) => (
                <div key={expense.id} className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] text-ink">{expense.description}</p>
                    <p className="text-[11px] text-faint">{titleCase(expense.category)} · {formatDate(expense.incurredAt)}</p>
                  </div>
                  <span className="text-[12px] tabular-nums text-muted">−{money(expense.amount, currency)}</span>
                </div>
              ))}
              {(event.invoices ?? []).length === 0 && (event.expenses ?? []).length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-faint">No invoices or expenses linked.</p>
              ) : null}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === 'documents' ? (
        <Card>
          <CardHeader title="Documents" subtitle="Contracts, floor plans, permits and supplier paperwork" />
          <CardBody>
            <EntityDocuments entityType="EVENT" entityId={event.id} />
          </CardBody>
        </Card>
      ) : null}

      {can('events.write') ? (
        <div className="flex justify-end border-t border-line pt-4">
          <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
            Archive this event
          </Button>
        </div>
      ) : null}

      <EventFormModal open={editOpen} onClose={() => setEditOpen(false)} event={event} />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => archive.mutate()}
        loading={archive.isPending}
        title="Archive this event?"
        description="The event will be removed from the active pipeline. Historical finance records are retained."
        confirmLabel="Archive event"
        tone="danger"
      />
      <Modal
        open={timelineOpen}
        onClose={() => setTimelineOpen(false)}
        title="Add run-of-show item"
        description="Give the crew a precise cue time and location."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTimelineOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={addTimeline.isPending}
              disabled={!timelineDraft.title.trim() || !timelineDraft.startAt}
              onClick={() => addTimeline.mutate()}
            >
              Add item
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {addTimeline.isError ? (
            <InlineNotice tone="critical">{addTimeline.error instanceof ApiError ? addTimeline.error.message : 'Could not add the item.'}</InlineNotice>
          ) : null}
          <Field label="Title" required>
            <Input
              value={timelineDraft.title}
              onChange={(event) => setTimelineDraft((draft) => ({ ...draft, title: event.target.value }))}
              placeholder="Doors open"
            />
          </Field>
          <FormGrid>
            <Field label="Type">
              <Select value={timelineDraft.kind} onChange={(event) => setTimelineDraft((draft) => ({ ...draft, kind: event.target.value }))}>
                {['SETUP', 'REHEARSAL', 'ACTIVITY', 'BREAK', 'TRANSPORT', 'TEARDOWN', 'OTHER'].map((kind) => (
                  <option key={kind} value={kind}>
                    {titleCase(kind)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Location">
              <Input
                value={timelineDraft.location}
                onChange={(event) => setTimelineDraft((draft) => ({ ...draft, location: event.target.value }))}
                placeholder="Main hall"
              />
            </Field>
          </FormGrid>
          <FormGrid>
            <Field label="Starts" required>
              <Input
                type="datetime-local"
                value={timelineDraft.startAt}
                onChange={(event) => setTimelineDraft((draft) => ({ ...draft, startAt: event.target.value }))}
              />
            </Field>
            <Field label="Ends">
              <Input
                type="datetime-local"
                value={timelineDraft.endAt}
                onChange={(event) => setTimelineDraft((draft) => ({ ...draft, endAt: event.target.value }))}
              />
            </Field>
          </FormGrid>
          <Field label="Notes">
            <Textarea
              rows={2}
              placeholder="Cue notes for the crew"
              value={timelineDraft.notes}
              onChange={(event) => setTimelineDraft((draft) => ({ ...draft, notes: event.target.value }))}
            />
          </Field>
        </div>
      </Modal>
    </Page>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-1">{label}</p>
      <div className="text-[12.5px] text-muted">{value}</div>
    </div>
  );
}
