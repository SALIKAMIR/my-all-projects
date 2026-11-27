import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  Plus,
  Sparkles,
  Ticket,
  TrendingUp,
} from 'lucide-react';
import { Badge, EventStatusBadge, PriorityBadge } from '../design-system/Badge';
import { ButtonLink } from '../design-system/Button';
import { Card, CardBody, CardHeader } from '../design-system/Card';
import { ChartCard, ProgressBar, axisProps, gridProps, tooltipProps } from '../design-system/Charts';
import { MetricCard } from '../design-system/MetricCard';
import { PageHeader } from '../design-system/PageHeader';
import { ErrorState, LoadingBlock, EmptyState } from '../design-system/States';
import { THead, TBody, TR, TD, TH, TableShell } from '../design-system/Table';
import { chartPalette, riseItem, stagger } from '../design-system/tokens';
import { motion } from 'framer-motion';
import { Page } from '../components/Page';
import { useAuth } from '../providers/AuthProvider';
import { dashboardApi } from '../services/dashboard';
import { ApiError } from '../services/api';
import { formatDate, formatDateTime, formatRange, money, number, relativeTime, titleCase } from '../utils/format';

const STATUS_ORDER = ['INQUIRY', 'TENTATIVE', 'PENDING_APPROVAL', 'CONFIRMED', 'COMPLETED', 'CANCELLED'];

export default function DashboardPage() {
  const { user, organization, can } = useAuth();
  const query = useQuery({ queryKey: ['dashboard'], queryFn: dashboardApi.get, refetchInterval: 120_000 });

  if (query.isLoading) {
    return (
      <Page>
        <PageHeader eyebrow="Workspace" title="Loading your workspace" />
        <LoadingBlock rows={8} />
      </Page>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Page>
        <PageHeader eyebrow="Workspace" title="Dashboard" />
        <ErrorState
          message={query.error instanceof ApiError ? query.error.message : 'Could not load the dashboard'}
          onRetry={() => query.refetch()}
        />
      </Page>
    );
  }

  const data = query.data;
  const currency = data.currency;
  const bookingTotal = Object.values(data.bookingStatusOverview).reduce((sum, value) => sum + value, 0);
  const eventTotal = Object.values(data.eventStatusOverview).reduce((sum, value) => sum + value, 0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = user?.name?.split(' ')[0] ?? 'there';

  return (
    <Page>
      <PageHeader
        eyebrow={formatDate(new Date())}
        title={`${greeting}, ${firstName}`}
        description={`${organization?.name ?? 'Your workspace'} at a glance — bookings, readiness and revenue in one place.`}
        actions={
          <>
            <ButtonLink to="/calendar" variant="secondary" icon={<CalendarDays className="h-3.5 w-3.5" />}>
              Calendar
            </ButtonLink>
            {can('events.write') ? (
              <ButtonLink to="/events?new=1" variant="primary" icon={<Plus className="h-3.5 w-3.5" />}>
                New event
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <motion.div variants={stagger} initial="initial" animate="animate" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div variants={riseItem}>
          <MetricCard
            label="Revenue this month"
            value={money(data.metrics.revenueThisMonth, currency, { decimals: false })}
            hint={`${money(data.metrics.revenue, currency, { compact: true })} collected all time`}
            icon={<CircleDollarSign className="h-4 w-4" />}
            series={data.revenueSeries.map((row) => row.revenue)}
          />
        </motion.div>
        <motion.div variants={riseItem}>
          <MetricCard
            label="Confirmed bookings"
            value={number(data.metrics.confirmedBookings)}
            hint={`${data.metrics.pendingInquiries} open inquir${data.metrics.pendingInquiries === 1 ? 'y' : 'ies'} · ${data.metrics.totalBookings} total`}
            icon={<Ticket className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={riseItem}>
          <MetricCard
            label="Upcoming events"
            value={number(data.metrics.upcomingEvents)}
            hint={`${data.metrics.inProgressEvents} in progress · ${data.metrics.completedEvents} completed`}
            icon={<CalendarDays className="h-4 w-4" />}
          />
        </motion.div>
        <motion.div variants={riseItem}>
          <MetricCard
            label="Open tasks"
            value={number(data.metrics.openTasks)}
            hint={`${data.metrics.venuesInMaintenance} venue${data.metrics.venuesInMaintenance === 1 ? '' : 's'} in maintenance`}
            icon={<ClipboardList className="h-4 w-4" />}
          />
        </motion.div>
      </motion.div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <ChartCard
          title="Revenue, last six months"
          subtitle="Recorded payments by month"
          action={
            <Link to="/finance" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted hover:text-ink">
              Finance <ArrowUpRight className="h-3 w-3" />
            </Link>
          }
          height={240}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.revenueSeries} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#171614" stopOpacity={0.16} />
                  <stop offset="100%" stopColor="#171614" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="month" {...axisProps} />
              <YAxis {...axisProps} tickFormatter={(value) => money(value, currency, { compact: true })} />
              <Tooltip {...tooltipProps} formatter={(value: number) => [money(value, currency, { decimals: false }), 'Revenue']} />
              <Area type="monotone" dataKey="revenue" stroke="#171614" strokeWidth={1.6} fill="url(#revenueFill)" dot={false} activeDot={{ r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card className="flex flex-col">
          <CardHeader title="Booking pipeline" subtitle={`${bookingTotal} bookings across all venues`} />
          <CardBody className="flex-1 space-y-4">
            {STATUS_ORDER.map((status) => {
              const count = data.bookingStatusOverview[status] ?? 0;
              return (
                <div key={status}>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-muted">{titleCase(status)}</span>
                    <span className="font-medium tabular-nums text-ink">{count}</span>
                  </div>
                  <ProgressBar value={bookingTotal ? (count / bookingTotal) * 100 : 0} tone={status === 'CANCELLED' ? 'muted' : 'ink'} />
                </div>
              );
            })}
          </CardBody>
          <div className="border-t border-line px-5 py-3">
            <Link to="/bookings" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-ink hover:underline">
              Open booking desk <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Next events"
            subtitle="Confirmed and planned productions"
            action={
              <Link to="/events" className="text-[11.5px] font-medium text-muted hover:text-ink">
                View all
              </Link>
            }
          />
          {data.upcomingEvents.length === 0 ? (
            <EmptyState compact icon={<Sparkles className="h-4 w-4" />} title="Nothing on the calendar" description="Create your first event to start planning." />
          ) : (
            <TableShell className="rounded-none border-0 shadow-none">
              <THead>
                <tr>
                  <TH>Event</TH>
                  <TH>Date</TH>
                  <TH>Venue</TH>
                  <TH>Status</TH>
                </tr>
              </THead>
              <TBody>
                {data.upcomingEvents.map((event) => (
                  <TR key={event.id}>
                    <TD>
                      <Link to={`/events/${event.id}`} className="group block">
                        <p className="text-[12.5px] font-medium text-ink group-hover:underline">{event.title}</p>
                        <p className="font-mono text-[10.5px] uppercase tracking-wide text-faint">{event.code}</p>
                      </Link>
                    </TD>
                    <TD className="whitespace-nowrap text-[12px] text-muted">{formatRange(event.startAt, event.endAt)}</TD>
                    <TD className="text-[12px] text-muted">{event.venue?.name ?? '—'}</TD>
                    <TD>
                      <EventStatusBadge status={event.status} />
                    </TD>
                  </TR>
                ))}
              </TBody>
            </TableShell>
          )}
        </Card>

        <Card>
          <CardHeader title="Deadlines" subtitle="Tasks due in the next two weeks" />
          <CardBody className="space-y-3">
            {data.deadlines.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-faint">No upcoming deadlines.</p>
            ) : (
              data.deadlines.map((task) => (
                <Link key={task.id} to="/tasks" className="block rounded-lg px-1 py-1.5 transition-colors hover:bg-subtle/60">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[12.5px] font-medium leading-snug text-ink">{task.title}</p>
                    <PriorityBadge priority={task.priority} />
                  </div>
                  <p className="mt-1 text-[11px] text-faint">
                    {formatDate(task.dueAt, 'short')} · {task.event?.title ?? 'General'} {task.assignee ? `· ${task.assignee.name}` : ''}
                  </p>
                </Link>
              ))
            )}
          </CardBody>
          <div className="border-t border-line px-5 py-3">
            <Link to="/tasks" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-ink hover:underline">
              Task board <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard title="Venue utilisation" subtitle="Next 90 days" height={220}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.venueUtilization.slice(0, 6)} layout="vertical" margin={{ top: 0, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid {...gridProps} horizontal={false} />
              <XAxis type="number" domain={[0, 100]} {...axisProps} tickFormatter={(value) => `${value}%`} />
              <YAxis type="category" dataKey="name" width={100} {...axisProps} />
              <Tooltip {...tooltipProps} formatter={(value: number) => [`${value}%`, 'Utilisation']} />
              <Bar dataKey="utilization" fill={chartPalette[0]} radius={[0, 4, 4, 0]} barSize={12} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card>
          <CardHeader title="Event mix" subtitle={`${eventTotal} events by stage`} />
          <CardBody className="space-y-3">
            {Object.entries(data.eventStatusOverview)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 6)
              .map(([status, count]) => (
                <div key={status} className="flex items-center justify-between gap-3">
                  <EventStatusBadge status={status as never} />
                  <span className="text-[12px] tabular-nums text-muted">{count}</span>
                </div>
              ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Top events by revenue" subtitle="All recorded payments" />
          <CardBody className="space-y-3">
            {data.eventPerformance.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-faint">No payments recorded yet.</p>
            ) : (
              data.eventPerformance.map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-ink">{row.title}</p>
                    <p className="font-mono text-[10px] uppercase tracking-wide text-faint">{row.code}</p>
                  </div>
                  <span className="shrink-0 text-[12px] font-medium tabular-nums text-ink">{money(row.revenue, currency, { compact: true })}</span>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader
            title="Client follow-ups"
            subtitle="Due in the next two weeks"
            action={
              <Link to="/clients" className="text-[11.5px] font-medium text-muted hover:text-ink">
                CRM
              </Link>
            }
          />
          <CardBody className="space-y-3">
            {data.followUps.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-faint">No follow-ups scheduled.</p>
            ) : (
              data.followUps.map((followUp) => (
                <Link
                  key={followUp.id}
                  to={`/clients/${followUp.client.id}`}
                  className="flex items-start justify-between gap-3 rounded-lg px-1 py-1.5 hover:bg-subtle/60"
                >
                  <div>
                    <p className="text-[12.5px] font-medium text-ink">{followUp.client.name}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted">{followUp.note}</p>
                  </div>
                  <Badge tone={new Date(followUp.dueAt) < new Date() ? 'critical' : 'outline'}>{formatDate(followUp.dueAt, 'short')}</Badge>
                </Link>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent activity" subtitle="Audit trail across the workspace" />
          <CardBody className="space-y-3.5">
            {data.recentActivity.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-faint">No activity recorded yet.</p>
            ) : (
              data.recentActivity.map((activity) => (
                <div key={activity.id} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-line-strong" />
                  <div className="min-w-0">
                    <p className="text-[12.5px] leading-snug text-ink">{activity.summary}</p>
                    <p className="mt-0.5 text-[11px] text-faint">
                      {activity.user?.name ?? 'System'} · {relativeTime(activity.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4 text-[11px] text-faint">
        <span className="inline-flex items-center gap-1.5">
          <TrendingUp className="h-3 w-3" /> {money(data.metrics.pendingPayments, currency, { compact: true })} outstanding
        </span>
        <span>{data.metrics.overdueInvoices} overdue invoice{data.metrics.overdueInvoices === 1 ? '' : 's'}</span>
        <span>{data.metrics.totalVenues} venues · {data.metrics.totalBookings} bookings</span>
        <span className="ml-auto">Last refreshed {formatDateTime(new Date())}</span>
      </div>
    </Page>
  );
}
